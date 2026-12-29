"use strict";
// The detail tables: what lists search, sort and limit by, in columns of its own (docs/engineering/sqlite-foundation.md). Each is made from the
// `data` of a definition and can be made again from it at any time; exports and digests come from the definition alone.
//   write(db, releaseId)  makes the rows of one release and its line in release_details; inside the caller's transaction
//   fill(db)              does so for every published release that has none yet, or those of an older FORMAT; one transaction for each
//   check(db)             the definitions whose rows are missing or are not what their data says
// A pack is checked for its form only, so `data` may hold anything. A value that is not one its column takes leaves the column empty: a
// list then does not find the entry by it, and the entry itself is whole. Nothing here refuses a release.
const { StorageError } = require("../contract.js");
const { transaction } = require("./connection.js");
const Contract = require("../../engine/content-contract.js");
const { DOES } = require("../../engine/homebrew-fields.js");
const ContentEffects = require("../../engine/content-effects.js");

// Raise it when the same data would give other rows. Every database then makes its rows again when it opens.
const FORMAT = 3;

// ---------- reading one value: what the column takes, or null ----------
const record = v => v !== null && typeof v === "object" && !Array.isArray(v) ? v : {};
const list = v => Array.isArray(v) ? v : [];
const line = v => typeof v === "string" && v.trim() && !v.includes("\0") ? v.trim() : null; // the database would cut a text at a NUL
const word = v => line(v)?.toLowerCase() ?? null;
const whole = (min, max) => v => Number.isInteger(v) && v >= min && v <= max ? v : null;
const flag = v => typeof v === "boolean" ? Number(v) : null;
const oneOf = (...known) => v => known.includes(v) ? v : null;
const oneWord = (...known) => v => oneOf(...known)(word(v));
const amount = v => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
const bonus = whole(-100, 100), count = whole(0, 1000000), feet = whole(0, 100000);
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"], SIZES = ["tiny", "small", "medium", "large", "huge", "gargantuan"];
const RARITIES = ["common", "uncommon", "rare", "very rare", "legendary", "artifact", "varies"];
const COPPER = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };
// a price in copper pieces; a part of one is none
function price(v) {
  const { amount: n, unit } = record(v), sum = amount(n) !== null && Object.hasOwn(COPPER, unit) ? Math.round(n * COPPER[unit] * 1000) / 1000 : null;
  return Number.isSafeInteger(sum) ? sum : null;
}
// The SRD's tables print one weight as "1½ lb."
function pounds(v) {
  if (typeof v !== "string") return amount(v);
  const m = /^(\d*)([½¼¾]?)(?:\s*lbs?\.?)?$/.exec(v.trim());
  return m && (m[1] || m[2]) ? Number(m[1]) + ({ "½": 0.5, "¼": 0.25, "¾": 0.75 }[m[2]] ?? 0) : null;
}
const near = (text, re) => { const m = re.exec(typeof text === "string" ? text : ""); return m ? feet(Number(m[1])) : null; };
// "30 ft., fly 60 ft. (hover)". What stands in brackets is true of another form or only at times, except hovering.
function speeds(v) {
  const text = typeof v === "number" ? v + " ft." : line(v) ?? "", plain = text.replace(/\([^)]*\)/g, "");
  return { walk: near(plain, /^\s*(?:walk(?:ing)?\s+)?(\d{1,4})\s*(?:ft|feet)/i), ...Object.fromEntries(["burrow", "climb", "fly", "swim"].map(k => [k, near(plain, new RegExp("\\b" + k + "\\s+(\\d{1,4})\\s*(?:ft|feet)", "i"))])), hover: text ? Number(/\(hover\b/i.test(text)) : null };
}
const senses = v => ({ ...Object.fromEntries(["blindsight", "darkvision", "tremorsense", "truesight"].map(k => [k, near(v, new RegExp("\\b" + k + "\\s+(\\d{1,4})\\s*(?:ft|feet)", "i"))])),
  // "14 + PB" grows with the level and is no number
  passive_perception: near(v, /passive perception\s+(\d{1,2})(?!\s*\+|\d)/i) });
// "1/4" as { num: 1, den: 4 }
function challenge(v) {
  const m = /^(\d{1,2})(?:\/([248]))?$/.exec(typeof v === "number" ? String(v) : line(v) ?? "");
  return m && (m[2] ? m[1] === "1" : Number(m[1]) <= 30) ? { num: Number(m[1]), den: Number(m[2] ?? 1) } : { num: null, den: null };
}
const scores = v => Object.fromEntries(ABILITIES.map(k => [k, whole(1, 30)(record(v)[k])]));
// "Large celestial (10 × 10 ft.), lawful evil", as a creature profile writes it
function kindLine(v) {
  const m = /^(tiny|small|medium|large|huge|gargantuan)\s+([a-z][^(,]*?)\s*(?:\(([^)]*)\))?\s*(?:,\s*(.+))?$/i.exec(line(v) ?? "");
  return m ? { size: m[1], type: m[2], tags: /\d/.test(m[3] ?? "") ? null : m[3], alignment: m[4] } : {};
}

// ---------- rows ----------
// Of each kind: the tables it fills, and for every standard field (engine/import-formats.js) where it goes: "table.column", several of them, or
// null for a field that stays in the data because nothing is found, sorted or limited by it. A test compares the fields with the standard.
// rows(data) answers [table, row] pairs; the rows of a table that has a position are in their order.
const features = (table, v, more = {}) => list(v).filter(f => line(record(f).name)).map(f => [table, { ...more, level: whole(0, 20)(f.level), name: line(f.name) }]);
const magic = d => ["magic_item_details", { type: line(d.type), category: word(d.category), attunement: d.attunement === undefined ? 0 : flag(d.attunement),
  charges_max: count(typeof d.charges === "number" ? d.charges : record(d.charges).max), recharge: line(record(d.charges).recharge), consumable: Number(d.consumable === true),
  // the SRD's files keep the bonuses together, and call them otherwise
  ac_bonus: bonus(d.acBonus ?? record(d.bonus).ac), attack_bonus: bonus(d.attackBonus ?? record(d.bonus).attack), damage_bonus: bonus(d.damageBonus ?? record(d.bonus).damage), save_bonus: bonus(d.saveBonus ?? record(d.bonus).saves),
  ability_check_bonus: bonus(d.abilityCheckBonus ?? record(d.bonus).abilityChecks), spell_attack_bonus: bonus(d.spellAttackBonus ?? record(d.bonus).spellAttack), spell_dc_bonus: bonus(d.spellDcBonus ?? record(d.bonus).spellDc) }];
const rarities = d => [...new Set(list(typeof d.rarity === "string" ? [d.rarity] : d.rarity).map(oneWord(...RARITIES)).filter(Boolean))].map(rarity => ["magic_item_rarities", { rarity }]);
const words = (table, column, v) => [...new Set(list(v).map(word).filter(Boolean))].map(w => [table, { [column]: w }]);
const MAGIC = { effects: "definition_effects.operation", type: "magic_item_details.type", category: "magic_item_details.category", rarity: "magic_item_rarities.rarity", attunement: "magic_item_details.attunement", charges: ["magic_item_details.charges_max", "magic_item_details.recharge"], consumable: "magic_item_details.consumable",
  acBonus: "magic_item_details.ac_bonus", attackBonus: "magic_item_details.attack_bonus", damageBonus: "magic_item_details.damage_bonus", saveBonus: "magic_item_details.save_bonus", abilityCheckBonus: "magic_item_details.ability_check_bonus", spellAttackBonus: "magic_item_details.spell_attack_bonus", spellDcBonus: "magic_item_details.spell_dc_bonus" };
const isMagic = d => ["type", "category", "rarity", "attunement", "charges", "consumable", "acBonus", "attackBonus", "damageBonus", "saveBonus", "abilityCheckBonus", "spellAttackBonus", "spellDcBonus"].some(k => d[k] != null);
const race = kind => d => [["race_details", { subrace_of: kind === "subrace" ? word(d.subraceOf) : null, size: oneWord(...SIZES)(d.size), speed: feet(d.speed), darkvision: feet(d.darkvision), hp_per_level: bonus(d.hpPerLevel) }], ...list(d.traits).map(line).filter(Boolean).map(name => ["race_traits", { name }])];
const SECTIONS = { traits: "trait", actions: "action", reactions: "reaction", legendaryActions: "legendary" };
const POWERS = { attack: "action", action: "action", "bonus action": "bonus action", spell: "action", reaction: "reaction", legendary: "legendary", "legendary action": "legendary" };
// a stat block's own columns; a creature profile has some of the same fields, in its own words
const creature = d => { const { num, den } = challenge(d.cr); return { size: oneWord(...SIZES)(d.size), type: word(d.type), tags: line(d.tags), alignment: line(d.alignment), ac: whole(1, 40)(d.ac), hp: whole(1, 9999)(d.hp), hit_dice: line(d.hitDice),
  ...speeds(d.speed), ...scores(d.abilities), challenge_num: num, challenge_den: den, xp: count(d.xp), ...senses(d.senses) }; };
function monster(d) {
  const form = d.form === undefined ? "stat-block" : oneOf("levels", "formula")(d.form), p = record(d.profile), named = v => line(record(v).name), of = { form, class: word(d.class), class_level: word(d.class) ? whole(1, 20)(d.classLevel) : null };
  if (form === "stat-block") return [["monster_details", { ...of, ...creature(d) }], ...Object.entries(SECTIONS).flatMap(([k, section]) => list(d[k]).filter(named).map(e => ["monster_features", { section, level: null, name: line(e.name) }]))];
  // armor class, hit points and a formula's ability scores are another number at each level: they stay in the profile
  const about = form === "levels" ? creature({ ...kindLine(p.type), speed: p.speed, abilities: p.abilities, senses: p.senses, ac: d.ac, hp: d.hp /* of one that is the same at every level */ }) : creature({});
  return [["monster_details", { ...of, ...about }], ...(form === "levels" ? list(p.attacks).filter(named).map(a => ["monster_features", { section: "action", level: null, name: line(a.name) }]) : []),
    ...list(form === "levels" ? p.powers : p.abilities).filter(named).map(a => ["monster_features", { section: POWERS[a.kind] ?? "trait", level: whole(0, 20)(a.level), name: line(a.name) }])];
}
const monsterColumns = (...names) => names.map(n => "monster_details." + n);
// a difficulty is a number, or words for one that grows
const hazard = d => [["hazard_details", { type: word(d.type), cost_copper: price(d.cost), starts: line(d.starts), lasts: line(d.lasts), detect: line(d.detect), disarm: line(d.disarm), save: oneOf(...ABILITIES)(d.save), dc: whole(1, 40)(d.dc), dc_rule: line(d.dc) }]];
const hazardFields = (...keys) => ({ ...Object.fromEntries(keys.map(k => [k, "hazard_details." + k])), save: "hazard_details.save", dc: ["hazard_details.dc", "hazard_details.dc_rule"], effects: "definition_effects.operation", text: null, page: null });
const KINDS = {
  race: { tables: ["race_details", "race_traits"], rows: race("race"),
    fields: { size: "race_details.size", speed: "race_details.speed", darkvision: "race_details.darkvision", hpPerLevel: "race_details.hp_per_level", traits: "race_traits.name", abilityBonus: null, languages: null, skills: null, tools: null, weapons: null, resistances: null, text: null } },
  subrace: { tables: ["race_details", "race_traits"], rows: race("subrace") },
  class: { tables: ["class_details", "class_features"], fields: { hitDie: "class_details.hit_die", skillCount: "class_details.skill_count", casting: ["class_details.casting_type", "class_details.casting_ability"], featuresByLevel: ["class_features.level", "class_features.name"], saves: null, skills: null, armor: null, weapons: null, tools: null, text: null },
    rows: d => [["class_details", { hit_die: oneOf(6, 8, 10, 12)(d.hitDie), skill_count: whole(0, 18)(d.skillCount), casting_type: oneWord("full", "half", "pact")(record(d.casting).type), casting_ability: oneWord(...ABILITIES)(record(d.casting).ability) }], ...features("class_features", d.featuresByLevel)] },
  subclass: { tables: ["subclass_details", "class_features"], fields: { subclassOf: "subclass_details.class", featuresByLevel: ["class_features.level", "class_features.name"], text: null },
    rows: d => [["subclass_details", { class: word(d.subclassOf) }], ...features("class_features", d.featuresByLevel)] },
  background: { tables: ["background_details"], fields: { toolChoices: "background_details.tool_choices", languageChoices: "background_details.language_choices", feature: "background_details.feature", skills: null, tools: null, text: null },
    rows: d => [["background_details", { tool_choices: whole(0, 10)(d.toolChoices), language_choices: whole(0, 10)(d.languageChoices), feature: line(d.feature) }]] },
  feat: { tables: ["feat_details"], fields: { prerequisite: "feat_details.prerequisite", abilityBonus: null, acBonus: null, saveBonus: null, initiativeBonus: null, speedBonus: null, hpPerLevel: null, hpMaxBonus: null, effects: "definition_effects.operation", text: null, page: null },
    rows: d => [["feat_details", { prerequisite: line(d.prerequisite) }]] },
  ability: { tables: ["ability_details"], fields: { effects: "definition_effects.operation", text: null }, rows: () => [["ability_details", {}]] },
  condition: { tables: ["condition_details", "condition_effects"], fields: { does: "condition_effects.does", text: null }, rows: d => [["condition_details", { levels: list(d.levels).length || null }], ...[...new Set(list(d.does))].filter(c => typeof c === "string" && Object.hasOwn(DOES, c)).map(does => ["condition_effects", { does }])] },
  spell: { tables: ["spell_details", "spell_classes"],
    fields: { level: "spell_details.level", school: "spell_details.school", castingTime: "spell_details.casting_time", range: "spell_details.range", components: ["spell_details.verbal", "spell_details.somatic", "spell_details.material"], duration: "spell_details.duration", concentration: "spell_details.concentration", ritual: "spell_details.ritual",
      classes: "spell_classes.class", damageType: "spell_details.damage_type", attack: "spell_details.attack", save: "spell_details.save", material: null, damage: null, text: null, page: null },
    rows: d => { const parts = Array.isArray(d.components) ? d.components.map(c => word(c)) : null, has = c => parts && Number(parts.includes(c));
      return [["spell_details", { level: whole(0, 9)(d.level), school: word(d.school), casting_time: line(d.castingTime), range: line(d.range), verbal: has("v"), somatic: has("s"), material: has("m"), duration: line(d.duration), concentration: Number(d.concentration === true), ritual: Number(d.ritual === true),
        damage_type: word(d.damageType), attack: oneWord("melee", "ranged")(d.attack), save: oneWord(...ABILITIES)(d.save) }], ...words("spell_classes", "class", d.classes)]; } },
  item: { tables: ["item_details", "magic_item_details", "magic_item_rarities"],
    fields: { cost: "item_details.cost_copper", weight: "item_details.weight", group: "item_details.item_group", tool: "item_details.tool", pack: "item_details.pack", mountOrVehicle: "item_details.mount_or_vehicle", capacity: "item_details.capacity", ...MAGIC, text: null, page: null },
    rows: d => [["item_details", { cost_copper: price(d.cost), weight: pounds(d.weight), item_group: line(d.group), tool: Number(d.tool === true), pack: Number(d.pack === true), mount_or_vehicle: Number(d.mountOrVehicle === true), capacity: amount(d.capacity) }], ...(isMagic(d) ? [magic(d), ...rarities(d)] : [])] },
  "magic-item": { tables: ["magic_item_details", "magic_item_rarities"], fields: { ...MAGIC, weight: null, text: null, page: null }, rows: d => [magic(d), ...rarities(d)] },
  weapon: { tables: ["weapon_details", "weapon_properties"],
    fields: { effects: "definition_effects.operation", category: "weapon_details.category", weaponKind: "weapon_details.weapon_kind", damage: "weapon_details.damage", damageType: "weapon_details.damage_type", properties: "weapon_properties.property", range: ["weapon_details.range_normal", "weapon_details.range_long"], versatile: "weapon_details.versatile", attackBonus: "weapon_details.attack_bonus", damageBonus: "weapon_details.damage_bonus",
      cost: "weapon_details.cost_copper", weight: "weapon_details.weight", text: null },
    rows: d => { const [normal, long] = list(d.range).map(feet), reach = normal != null && long != null && normal <= long;
      return [["weapon_details", { category: oneWord("simple", "martial")(d.category), weapon_kind: oneWord("melee", "ranged")(d.weaponKind), damage: line(d.damage), damage_type: word(d.damageType), range_normal: reach ? normal : null, range_long: reach ? long : null, versatile: line(d.versatile), attack_bonus: bonus(d.attackBonus), damage_bonus: bonus(d.damageBonus),
        cost_copper: price(d.cost), weight: pounds(d.weight) }], ...words("weapon_properties", "property", d.properties)]; } },
  armor: { tables: ["armor_details"],
    fields: { effects: "definition_effects.operation", category: "armor_details.category", baseAc: "armor_details.base_ac", dex: "armor_details.dex", strength: "armor_details.strength", stealthDisadvantage: "armor_details.stealth_disadvantage", acBonus: "armor_details.ac_bonus", cost: "armor_details.cost_copper", weight: "armor_details.weight", text: null },
    rows: d => [["armor_details", { category: oneWord("light", "medium", "heavy", "shield")(d.category), base_ac: whole(0, 30)(d.baseAc), dex: oneWord("full", "max2", "none")(d.dex), strength: whole(0, 30)(d.strength), stealth_disadvantage: Number(d.stealthDisadvantage === true), ac_bonus: bonus(d.acBonus), cost_copper: price(d.cost), weight: pounds(d.weight) }]] },
  effect: { tables: ["effect_details", "effect_operations"], fields: { operations: ["effect_operations.operation", "effect_operations.target"], duration: ["effect_details.duration_kind", "effect_details.rounds", "effect_details.event"], text: null },
    rows: d => { const t = record(d.duration ?? { kind: "permanent" }), kind = oneOf("permanent", "rounds", "event", "turn")(t.kind); // an effect that does not say lasts until it is taken off
      return [["effect_details", { duration_kind: kind, rounds: kind === "rounds" ? whole(1, 10000)(t.rounds) : null, event: kind === "event" ? line(t.event) : null }],
        ...list(d.operations).filter(o => line(record(o).kind)).map(o => ["effect_operations", { operation: line(o.kind), target: line(o.stat) ?? line(o.roll) ?? line(o.damage) ?? line(o.id) }])]; } },
  monster: { tables: ["monster_details", "monster_features"], rows: monster,
    fields: { size: "monster_details.size", type: "monster_details.type", tags: "monster_details.tags", alignment: "monster_details.alignment", class: "monster_details.class", classLevel: "monster_details.class_level", ac: "monster_details.ac", hp: "monster_details.hp", hitDice: "monster_details.hit_dice",
      speed: monsterColumns("walk", "burrow", "climb", "fly", "swim", "hover"), "abilities/str": "monster_details.str", "abilities/dex": "monster_details.dex", "abilities/con": "monster_details.con", "abilities/int": "monster_details.int", "abilities/wis": "monster_details.wis", "abilities/cha": "monster_details.cha",
      senses: monsterColumns("blindsight", "darkvision", "tremorsense", "truesight", "passive_perception"), cr: monsterColumns("challenge_num", "challenge_den"), xp: "monster_details.xp", traits: "monster_features.name", actions: "monster_features.name", reactions: "monster_features.name", legendaryActions: "monster_features.name",
      acNote: null, saves: null, skills: null, vulnerabilities: null, resistances: null, immunities: null, conditionImmunities: null, languages: null, legendaryIntro: null } },
  // ac and hp are those of the sheet or stat block that the entry has; one that points at a monster has them there
  npc: { tables: ["npc_details"],
    fields: { race: "npc_details.race", class: "npc_details.class", level: "npc_details.level", role: "npc_details.role", size: "npc_details.size", type: "npc_details.type", alignment: "npc_details.alignment", monster: "npc_details.monster_id", "statBlock/ac": "npc_details.ac", "statBlock/hp": "npc_details.hp",
      ...Object.fromEntries(["subclass", "text", "dmNotes", "picture", ...["hitDice", "speed", "abilities", "saves", "skills", "vulnerabilities", "resistances", "immunities", "conditionImmunities", "senses", "languages", "cr", "traits", "actions", "reactions"].map(k => "statBlock/" + k)].map(k => [k, null])) },
    rows: d => { const n = record(d.statBlock ?? d.sheet), name = word(d.class);
    return [["npc_details", { race: line(d.race), class: name, level: name ? whole(1, 20)(d.level) : null, role: line(d.role), size: oneWord(...SIZES)(d.size ?? n.size), type: word(d.type ?? record(d.statBlock).type), alignment: line(d.alignment ?? n.alignment), ac: whole(1, 40)(n.ac), hp: whole(1, 9999)(n.hpMax ?? n.hp),
      stats: d.statBlock ? "stat-block" : d.sheet ? "sheet" : d.monster ? "monster" : null, monster_id: !d.statBlock && !d.sheet && Contract.parseKey(d.monster) ? d.monster : null }]]; } },
  poison: { tables: ["hazard_details"], rows: hazard, fields: { ...hazardFields("type"), cost: "hazard_details.cost_copper" } },
  disease: { tables: ["hazard_details"], rows: hazard, fields: hazardFields("starts", "lasts") },
  trap: { tables: ["hazard_details"], rows: hazard, fields: hazardFields("type", "starts", "detect", "disarm") },
  madness: { tables: ["hazard_details"], rows: hazard, fields: hazardFields("type", "lasts") },
  mechanic: { tables: ["campaign_details"], rows: d => [["campaign_details", { item_group: line(d.group) }]], fields: { group: "campaign_details.item_group", effects: "definition_effects.operation", text: null, page: null } },
  lore: { tables: ["campaign_details"], rows: d => [["campaign_details", { item_group: line(d.group) }]], fields: { group: "campaign_details.item_group", text: null, page: null } }
};
// an entry of any kind may say what it does (engine/content-effects.js)
for (const k of Object.values(KINDS)) k.tables.push(...ContentEffects.TABLES);
// parents before their children, and the other way round to take them away
const ORDERED = new Set(["condition_effects", "race_traits", "class_features", "effect_operations", "monster_features", "definition_effects"]);
const TABLES = [...new Set(Object.values(KINDS).flatMap(k => k.tables))].sort((a, b) => Number(!a.endsWith("_details")) - Number(!b.endsWith("_details")));

// The rows of one definition: [table, row] with the key, and the position where the table has one.
function rowsOf(kind, data) {
  if (!Object.hasOwn(KINDS, kind)) return [];
  const at = new Map();
  return [...KINDS[kind].rows(record(data)), ...ContentEffects.rows(kind, record(data))].map(([table, row]) => {
    if (!ORDERED.has(table)) return [table, { ...(table.endsWith("_details") && { kind }), ...row }];
    const position = at.get(table) ?? 0;
    at.set(table, position + 1);
    return [table, { position, ...row }];
  });
}

// ---------- filling ----------
const definitions = (db, releaseId) => db.prepare("SELECT public_id AS id, kind, body FROM definitions WHERE release_id = ? ORDER BY public_id").all(releaseId);
function write(db, releaseId) {
  const ready = new Map(), put = (table, row) => {
    const names = Object.keys(row), key = table + names.join();
    if (!ready.has(key)) ready.set(key, db.prepare(`INSERT INTO ${table} (release_id, public_id, ${names.join(", ")}) VALUES (?, ?${", ?".repeat(names.length)})`));
    return values => ready.get(key).run(...values);
  };
  for (const d of definitions(db, releaseId)) for (const [table, row] of rowsOf(d.kind, JSON.parse(d.body))) put(table, row)([releaseId, d.id, ...Object.values(row)]);
  db.prepare("INSERT INTO release_details (release_id, format) VALUES (?, ?)").run(releaseId, FORMAT); // from here on they cannot change
}
function fill(db) {
  const late = db.prepare("SELECT release_id AS id FROM releases r WHERE published_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM release_details d WHERE d.release_id = r.release_id AND d.format = ?) ORDER BY release_id").all(FORMAT);
  for (const { id } of late) transaction(db, () => {
    db.prepare("DELETE FROM release_details WHERE release_id = ?").run(id);
    for (const table of [...TABLES].reverse()) db.prepare(`DELETE FROM ${table} WHERE release_id = ?`).run(id);
    write(db, id);
  });
  return late.map(r => r.id);
}

// ---------- checking ----------
const text = rows => rows.map(([table, row]) => table + JSON.stringify(Object.keys(row).sort().map(k => [k, row[k] ?? null]))).sort().join("\n");
// Answers { ok, releases, wrong }: the releases without their line, and the keys whose rows are missing or not as they should be, the first hundred.
function check(db) {
  const releases = db.prepare("SELECT release_id AS id, (SELECT format FROM release_details d WHERE d.release_id = r.release_id) AS format FROM releases r WHERE published_at IS NOT NULL ORDER BY release_id").all(), wrong = [];
  for (const { id } of releases) {
    const there = new Map();
    for (const table of TABLES) for (const { release_id, public_id, ...row } of db.prepare(`SELECT * FROM ${table} WHERE release_id = ?`).all(id)) there.set(public_id, [...(there.get(public_id) ?? []), [table, row]]);
    for (const d of definitions(db, id)) if (wrong.length < 100 && text(there.get(d.id) ?? []) !== text(rowsOf(d.kind, JSON.parse(d.body)))) wrong.push({ releaseId: id, key: d.id });
  }
  const late = releases.filter(r => r.format !== FORMAT).map(r => r.id);
  return { ok: !late.length && !wrong.length, releases: late, wrong };
}

// ---------- lists for a game ----------
// What each kind can be asked for, and how a value becomes a condition. Each value is bound. Every list also takes `text`, a part of the name.
// A value that a reader does not take is refused, so a mistake does not look like an empty list.
const eighths = v => { const { num, den } = challenge(v); return num === null ? null : num * 8 / den; };
const is = (column, read) => [`x.${column} = ?`, read], among = (table, column) => [`EXISTS (SELECT 1 FROM ${table} c WHERE c.release_id = x.release_id AND c.public_id = x.public_id AND c.${column} = ?)`, word];
const CR = "x.challenge_num * 8 / x.challenge_den";
const FILTERS = {
  spell: { level: is("level", whole(0, 9)), school: is("school", word), class: among("spell_classes", "class"), ritual: is("ritual", flag), concentration: is("concentration", flag) },
  monster: { type: is("type", word), size: is("size", word), class: is("class", word), challenge: [CR + " = ?", eighths], challengeFrom: [CR + " >= ?", eighths], challengeTo: [CR + " <= ?", eighths] },
  "magic-item": { rarity: among("magic_item_rarities", "rarity"), attunement: is("attunement", flag) },
  npc: { race: ["x.race = ? COLLATE NOCASE", line], class: is("class", word) },
  subclass: { class: is("class", word) }, subrace: { race: is("subrace_of", word) },
  weapon: { category: is("category", word) }, armor: { category: is("category", word) }
};
const HANDLERS = {
  // The entries of one kind that a key means in this game, by name. Only what the game's bindings lead to, so never an entry of a
  // release that it does not use, and of two with one key the one that was chosen. A player is not told of what only the DM may see.
  "definition.find": (db, { gameId, role, kind, text: part, filters = {}, limit = 100, offset = 0 }) => {
    if (!Object.hasOwn(KINDS, kind)) throw new StorageError("INVALID_ARGUMENT", "definition.find: kind.");
    const table = KINDS[kind].tables[0], values = [];
    // an entry that another of its collection stands for is kept for the games that name it, and is in no list
    const where = ["NOT EXISTS (SELECT 1 FROM definition_edges e WHERE e.to_release_id = d.release_id AND e.to_public_id = d.public_id AND e.to_kind = d.kind AND e.release_id = d.release_id AND e.relation = 'replaces')"];
    if (role !== "dm") where.push("d.dm_only = 0");
    if (part) { where.push("instr(lower(d.name), lower(?)) > 0"); values.push(part); }
    for (const [k, v] of Object.entries(filters)) {
      if (!Object.hasOwn(FILTERS[kind] ?? {}, k)) throw new StorageError("INVALID_ARGUMENT", `definition.find: a list of ${kind} has no filter ${JSON.stringify(k)}.`);
      const [condition, take] = FILTERS[kind][k], value = take(v);
      if (value === null) throw new StorageError("INVALID_ARGUMENT", `definition.find: ${k}.`);
      where.push(condition); values.push(value);
    }
    const found = db.prepare(`SELECT d.name, d.dm_only, s.source_id, s.name AS collection, x.* FROM game_bindings b JOIN definitions d USING (release_id, public_id) JOIN ${table} x USING (release_id, public_id)
      JOIN releases r USING (release_id) JOIN content_sources s USING (source_key) WHERE b.game_id = ? AND b.kind = ?${where.map(w => " AND " + w).join("")} ORDER BY d.name COLLATE NOCASE, d.public_id LIMIT ? OFFSET ?`).all(gameId, kind, ...values, limit, offset);
    const more = KINDS[kind].tables.filter(t => t !== table).map(t => [t, db.prepare(`SELECT * FROM ${t} WHERE release_id = ? AND public_id = ? ORDER BY ${ORDERED.has(t) ? "position" : 1}`)]);
    return found.map(({ release_id, public_id, kind: k, name, dm_only, source_id, collection, ...details }) => ({ key: public_id, kind: k, name, dmOnly: dm_only === 1, releaseId: release_id, sourceId: source_id, collection, details,
      lists: Object.fromEntries(more.map(([t, all]) => [t, all.all(release_id, public_id).map(({ release_id: _r, public_id: _p, ...row }) => row)])) }));
  },
  "content.check": db => check(db)
};

module.exports = { FORMAT, KINDS, TABLES, FILTERS, HANDLERS, rowsOf, write, fill, check };
