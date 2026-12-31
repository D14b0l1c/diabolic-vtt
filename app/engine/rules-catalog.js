// Diabolic VTT - the rules catalog: one merged list of the options a character can be built and equipped from.
// Four sources, kept apart by namespace in the content catalog (content-catalog.js):
//   srd       the System Reference Document 5.1 files in app/catalogs/srd-5.1 (namespace "srd-5-1")
//   campaign  the optional campaign pack file content/rules-catalog.json     (namespace "campaign")
//   custom    entries people add at the table, stored in the game state      (namespace "custom")
//   homebrew  the installed collections this game uses (workshop-library.js)   (a namespace "hb-..." for each)
// Every option has the id "<namespace>:<kind>:<id>", for example "srd-5-1:weapon:longsword".
// Pure: no files, no network, no DOM. Shared by the server, the tests and (later) the browser. See docs/rules-catalog.md.
(function (root) {
  "use strict";
  const ContentCatalog = typeof module !== "undefined" && module.exports ? require("./content-catalog.js") : root.ContentCatalog;
  const Rulesets = typeof module !== "undefined" && module.exports ? require("./rulesets.js") : root.Rulesets;

  const ContentEffects = typeof module !== "undefined" && module.exports ? require("./content-effects.js") : root.ContentEffects;

  // The kinds this catalog offers. "magic-item" is kept in the content catalog as an item; "ability" is a feature or trait.
  const KINDS = Object.freeze(["race", "class", "background", "feat", "spell", "weapon", "armor", "item", "magic-item", "ability", "condition"]);
  const CUSTOM_KINDS = Object.freeze(KINDS.filter(k => k !== "condition")); // what people may add at the table
  const LABELS = Object.freeze({ race: "Race", class: "Class", background: "Background", feat: "Feat", spell: "Spell", weapon: "Weapon",
    armor: "Armor", item: "Item", "magic-item": "Magic item", ability: "Ability or feature", condition: "Condition" });
  const NAMESPACES = Object.freeze({ srd: "srd-5-1", campaign: "campaign", custom: "custom" });
  const SOURCES = { core: "srd", campaign: "campaign", local: "custom" };
  const LIMITS = Object.freeze({ name: 80, text: 6000, packText: 16000, custom: 400, customPerPlayer: 100, packEntries: 1500, creator: 40 });
  const LOCAL_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
  const RESERVED = ["kind", "id", "name", "text", "dmOnly", "references", "creator"];

  // ---------- structured fields ----------
  // Each field checks one value. Strict (a campaign pack, the SRD files): a wrong value is an error. Otherwise (something typed
  // at the table): the value is trimmed or clamped into range, and dropped when nothing usable is left.
  const fail = (strict, key) => { if (strict) throw new TypeError("Invalid " + key); return undefined; };
  const str = max => (v, strict, key) => {
    if (strict) return typeof v === "string" && v.length <= max ? v.trim() || undefined : fail(true, key);
    return (typeof v === "string" || typeof v === "number" ? String(v) : "").trim().slice(0, max) || undefined;
  };
  const int = (lo, hi) => (v, strict, key) => {
    if (strict) return Number.isInteger(v) && v >= lo && v <= hi ? v : fail(strict, key);
    if (typeof v === "boolean" || v === "") return undefined;
    v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(Math.round(v), lo), hi) : undefined;
  };
  const number = (lo, hi) => (v, strict, key) => {
    if (strict) return typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : fail(strict, key);
    if (typeof v === "boolean" || v === "") return undefined;
    v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : undefined;
  };
  const bool = (v, strict, key) => typeof v === "boolean" ? v : strict ? fail(strict, key) : v === "true" || v === 1 ? true : undefined;
  const oneOf = (...options) => (v, strict, key) => options.includes(v) ? v : fail(strict, key);
  const strings = (count, max) => (v, strict, key) => {
    if (typeof v === "string" && !strict) v = v.split(",");
    if (!Array.isArray(v) || (strict && v.length > count)) return fail(strict, key);
    const out = v.slice(0, 200).map(x => str(max)(x, strict, key)).filter(x => x !== undefined).slice(0, count);
    if (strict && out.length !== v.length) return fail(strict, key);
    return out.length ? out : undefined;
  };
  const DICE = /^(\d{1,2}d\d{1,3}|\d{1,3})([+-](\d{1,2}d\d{1,3}|\d{1,3})){0,3}$/;
  const dice = (v, strict, key) => {
    if (typeof v !== "string") return fail(strict, key);
    const e = strict ? v : v.replace(/\s/g, "").toLowerCase();
    return DICE.test(e) ? e : fail(strict, key);
  };
  const COINS = ["cp", "sp", "ep", "gp", "pp"];
  const cost = (v, strict, key) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return fail(strict, key);
    const amount = number(0, 1e7)(v.amount, strict, key);
    if (amount === undefined || !COINS.includes(v.unit)) return fail(strict, key);
    return { amount, unit: v.unit };
  };
  const reach = (v, strict, key) => { // a ranged or thrown weapon: [normal, long] in feet
    if (!Array.isArray(v) || v.length !== 2) return fail(strict, key);
    const out = v.map(x => int(0, 5000)(x, strict, key));
    return out.includes(undefined) ? fail(strict, key) : out;
  };
  // an object with a fixed set of optional parts, each checked by its own rule; empty means absent
  const shape = parts => (v, strict, key) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return fail(strict, key);
    if (strict) for (const k of Object.keys(v)) if (!Object.hasOwn(parts, k)) return fail(strict, key + "." + k.slice(0, 40));
    const out = {};
    for (const [k, check] of Object.entries(parts)) {
      if (v[k] == null) continue;
      const x = check(v[k], strict, key + "." + k);
      if (x !== undefined) out[k] = x;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const listOf = (count, check) => (v, strict, key) => {
    if (!Array.isArray(v) || (strict && v.length > count)) return fail(strict, key);
    const out = v.slice(0, 200).map(x => check(x, strict, key)).filter(x => x !== undefined).slice(0, count);
    if (strict && out.length !== v.length) return fail(strict, key);
    return out.length ? out : undefined;
  };
  const optionId = (v, strict, key) => parseId(v) ? v : fail(strict, key); // the full id of another option
  const contents = (v, strict, key) => { // what a pack holds: [{ id, quantity }]
    const out = listOf(40, shape({ id: optionId, quantity: int(1, 9999) }))(v, strict, key);
    if (!out) return out;
    if (strict && out.some(x => !x.id)) return fail(true, key);
    const kept = out.filter(x => x.id);
    return kept.length ? kept : undefined;
  };
  const rarityByBonus = (v, strict, key) => { // for a "+1, +2 or +3" item: { "1": "uncommon", "2": "rare", "3": "very rare" }
    if (!v || typeof v !== "object" || Array.isArray(v)) return fail(strict, key);
    const out = {};
    for (const [k, x] of Object.entries(v).slice(0, 10)) {
      if (!/^[1-9]$/.test(k)) { if (strict) return fail(strict, key); continue; }
      const r = str(20)(x, strict, key); if (r !== undefined) out[k] = r;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const bonus = int(-10, 10), weight = number(0, 100000), page = int(1, 9999);
  const ABILITY_KEYS = ["str", "dex", "con", "int", "wis", "cha"];
  const CLASS_IDS = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];
  const abilityMap = (lo, hi) => shape(Object.fromEntries(ABILITY_KEYS.map(k => [k, int(lo, hi)])));
  // what a thing gives or takes, as data (docs/import-formats.md, "Effects"); the sheet carries out what holds by itself (item-effects.js)
  const effects = (v, strict, key) => {
    if (!Array.isArray(v) || !ContentEffects) return fail(strict, key);
    const out = v.slice(0, ContentEffects.LIMITS.effects).filter(e => !ContentEffects.check({ effects: [e] }).length).map(e => { const { from, ...rest } = e; return JSON.parse(JSON.stringify(rest)); });
    if (strict && out.length !== v.length) return fail(strict, key);
    return out.length ? out : undefined;
  };
  const FIELDS = Object.freeze({
    ability: { effects }, condition: {},
    // The numbers the character builder fills a sheet with. All optional: an entry with a name and text only is a plain note.
    race: { size: oneOf("small", "medium", "large"), speed: int(0, 120), darkvision: int(0, 300), abilityBonus: abilityMap(-4, 4), languages: strings(8, 30),
      skills: strings(6, 20), tools: strings(6, 60), weapons: strings(12, 60), resistances: strings(10, 20), traits: strings(12, 60), hpPerLevel: int(0, 5) },
    // a "class" entry that names subclassOf is a subclass of that class: its features by the class level they arrive at
    class: { subclassOf: oneOf(...CLASS_IDS), featuresByLevel: listOf(40, shape({ level: int(1, 20), name: str(120) })) },
    background: { skills: strings(2, 20), tools: strings(2, 60), toolChoices: int(0, 2), languageChoices: int(0, 2), feature: str(120) },
    feat: { effects, prerequisite: str(200), benefits: strings(12, 600), page, abilityBonus: abilityMap(0, 2), acBonus: bonus, saveBonus: bonus, initiativeBonus: bonus,
      speedBonus: int(-60, 60), hpPerLevel: int(0, 5), hpMaxBonus: int(0, 100) },
    // damage, damageType and attack or save give a cantrip its attack line on the sheet
    spell: { level: int(0, 9), school: str(30), ritual: bool, concentration: bool, castingTime: str(160), range: str(80),
      components: strings(3, 2), material: str(400), duration: str(80), classes: strings(12, 30), page,
      damage: dice, damageType: str(20), attack: oneOf("ranged", "melee"), save: oneOf(...ABILITY_KEYS) },
    weapon: { effects, category: oneOf("simple", "martial"), weaponKind: oneOf("melee", "ranged"), damage: dice, damageType: str(20),
      properties: strings(10, 30), range: reach, versatile: dice, attackBonus: bonus, damageBonus: bonus, cost, weight },
    armor: { effects, category: oneOf("light", "medium", "heavy", "shield"), baseAc: int(0, 30), dex: oneOf("full", "max2", "none"), ac: str(60),
      strength: int(0, 30), stealthDisadvantage: bool, acBonus: bonus, cost, weight },
    // tool, pack and mountOrVehicle say which equipment table an item belongs to; none of them means ordinary gear
    item: { effects, group: str(40), tool: bool, pack: bool, mountOrVehicle: bool, contents, speed: shape({ amount: number(0, 1000), unit: oneOf("ft.", "mph") }),
      capacity: number(0, 1e7), costMultiplier: number(0, 100), weightMultiplier: number(0, 100), page, acBonus: bonus, attackBonus: bonus, damageBonus: bonus, saveBonus: bonus, cost, weight },
    "magic-item": { effects, category: str(30), type: str(160), rarity: strings(6, 20), attunement: bool,
      acBonus: bonus, attackBonus: bonus, damageBonus: bonus, saveBonus: bonus, abilityCheckBonus: bonus, spellAttackBonus: bonus, spellDcBonus: bonus,
      // a "+1, +2 or +3" item: the bonuses to choose from, what they apply to and the rarity each has
      bonusChoices: listOf(5, bonus), bonusTo: strings(7, 20), bonusRarity: rarityByBonus,
      baseItem: shape({ kind: oneOf("weapon", "armor", "shield", "ammunition"), ids: strings(40, 60), categories: strings(4, 10), exclude: strings(20, 60), restriction: str(160) }),
      attunementBy: shape({ kind: oneOf("class", "race", "alignment", "spellcaster"), values: strings(12, 30) }),
      charges: shape({ max: int(0, 999), roll: str(20), recharge: str(80) }), consumable: bool, weight, page },
  });

  // One entry in the flat shape packs and custom entries share: kind, name, text, dmOnly and the kind's structured fields.
  function cleanEntry(raw, strict, textMax) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("An entry must be an object");
    const kind = raw.kind, fields = Object.hasOwn(FIELDS, kind) ? FIELDS[kind] : null;
    if (typeof kind !== "string" || !fields) throw new RangeError("Unknown kind: " + String(kind).slice(0, 40));
    if (strict) for (const k of Object.keys(raw)) if (!RESERVED.includes(k) && !Object.hasOwn(fields, k)) throw new TypeError(`Unknown field for a ${kind}: ${k.slice(0, 40)}`);
    const name = strict ? (typeof raw.name === "string" && raw.name.trim() && raw.name.length <= LIMITS.name ? raw.name.trim() : fail(true, "name"))
      : String(raw.name ?? "").replace(/[<>]/g, "").trim().slice(0, LIMITS.name);
    if (!name) throw new TypeError("A name is required");
    if (strict && raw.text != null && (typeof raw.text !== "string" || raw.text.length > textMax)) fail(true, "text");
    if (strict && raw.dmOnly != null && typeof raw.dmOnly !== "boolean") fail(true, "dmOnly");
    const out = { kind, name, text: String(raw.text ?? "").slice(0, textMax) };
    if (raw.dmOnly === true) out.dmOnly = true;
    for (const [k, check] of Object.entries(fields)) {
      if (raw[k] == null) continue;
      const v = check(raw[k], strict, k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }

  // ---------- ids ----------
  // Magic items share the content catalog's "item" kind with ordinary gear, so they are stored there under a prefixed id
  // (the SRD has a potion of healing in both tables). The id people see always carries the kind used here.
  const MAGIC = "magic-item-";
  const inner = (kind, id) => kind === "magic-item" ? { kind: "item", id: MAGIC + id } : { kind, id };
  const publicId = e => [e.namespace, e.data.kind, e.data.kind === "magic-item" ? e.id.slice(MAGIC.length) : e.id].join(":");
  function parseId(id) {
    const m = typeof id === "string" && id.length <= 200 ? /^([a-z0-9][a-z0-9-]{0,79}):([a-z-]{1,20}):([a-z0-9][a-z0-9-]{0,59})$/.exec(id) : null;
    return m && KINDS.includes(m[2]) ? { namespace: m[1], kind: m[2], id: m[3] } : null;
  }
  function packEntry(e, id, extra) {
    const { kind, name, text, dmOnly, ...fields } = e, at = inner(kind, id);
    return { kind: at.kind, id: at.id, name, visibility: dmOnly ? "dm" : "player", references: [], data: { kind, text, fields, ...extra } };
  }
  const pack = (source, namespace, entries, extra) => ({ version: 1, ruleset: Rulesets.DEFAULT, namespace, source, entries, ...extra });

  // ---------- the three packs ----------
  const paragraphs = (...parts) => parts.flat().filter(Boolean).join("\n\n");
  const pounds = v => typeof v === "number" ? v : typeof v === "string" && Number.isFinite(parseFloat(v.replace("½", ".5").replace("¼", ".25"))) ? parseFloat(v.replace("½", ".5").replace("¼", ".25")) : null;
  // files: { weapons, armor, gear, tools, packs, "mounts-vehicles", "magic-items", spells, feats, conditions }, each the parsed array from app/catalogs/srd-5.1.
  // Ids are the files' own. Gear, tools, equipment packs and mounts and vehicles are all items (the last three are marked); a missing file is an empty list.
  function srdPack(files) {
    const f = name => Array.isArray(files && files[name]) ? files[name] : [];
    const rows = [
      ...f("weapons").map(({ id, kind, ...w }) => [id, { ...w, kind: "weapon", weaponKind: kind }]),
      ...f("armor").map(({ id, ...a }) => [id, { ...a, kind: "armor" }]),
      ...f("gear").map(({ id, ...g }) => [id, { ...g, kind: "item", weight: pounds(g.weight) }]),
      ...f("tools").map(({ id, ...t }) => [id, { ...t, kind: "item", tool: true, weight: pounds(t.weight) }]),
      ...f("packs").map(({ id, contents: c, ...p }) => [id, { ...p, kind: "item", pack: true, weight: pounds(p.weight),
        contents: (c || []).map(x => ({ id: NAMESPACES.srd + ":item:" + x.id, quantity: x.quantity })) }]),
      ...f("mounts-vehicles").map(({ id, ...v }) => [id, { ...v, kind: "item", mountOrVehicle: true, weight: pounds(v.weight) }]),
      // the files give a magic item one bonus object; here each bonus is its own field, the same ones custom entries use
      ...f("magic-items").map(({ id, description, bonus: b, ...m }) => [id, { ...m, kind: "magic-item", text: paragraphs(description), ...(b ? { acBonus: b.ac, attackBonus: b.attack,
        damageBonus: b.damage, saveBonus: b.saves, abilityCheckBonus: b.abilityChecks, spellAttackBonus: b.spellAttack, spellDcBonus: b.spellDc } : {}) }]),
      ...f("spells").map(({ id, description, higherLevels, ...s }) => [id, { ...s, kind: "spell", text: paragraphs(description, higherLevels && "At higher levels. " + higherLevels) }]),
      ...f("feats").map(({ id, description, ...t }) => [id, { ...t, kind: "feat", text: paragraphs(description) }]),
      ...f("conditions").map(({ id, name, description, effects, levels }) => [id, { kind: "condition", name, text: paragraphs(description, effects, (levels || []).map((l, i) => `Level ${i + 1}: ${l}`)) }]),
    ];
    return pack("core", NAMESPACES.srd, rows.map(([id, e]) => packEntry(cleanEntry(e, true, LIMITS.packText), id)),
      { license: "System Reference Document 5.1, CC BY 4.0" });
  }
  // The campaign pack file. `raw` is the parsed JSON or its text; nothing (null, undefined, an empty file) means no pack.
  // Anything wrong with it is an error: the caller decides what a rejected pack means.
  function campaignPack(raw) {
    if (typeof raw === "string") { if (!raw.trim()) return null; raw = JSON.parse(raw); }
    if (raw == null) return null;
    if (typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("The pack must be an object");
    for (const k of Object.keys(raw)) if (!["version", "license", "entries"].includes(k)) throw new TypeError("Unknown pack field: " + k.slice(0, 40));
    if (raw.version !== 1) throw new RangeError("Unsupported pack version");
    if (!Array.isArray(raw.entries) || raw.entries.length > LIMITS.packEntries) throw new TypeError("entries must be a list of at most " + LIMITS.packEntries);
    const entries = raw.entries.map((e, i) => {
      try {
        const clean = cleanEntry(e, true, LIMITS.packText);
        if (typeof e.id !== "string" || !LOCAL_ID.test(e.id)) throw new TypeError("Invalid id");
        if (e.creator != null) throw new TypeError("Unknown field for a " + clean.kind + ": creator");
        const out = packEntry(clean, e.id);
        if (e.references != null) {
          if (!Array.isArray(e.references) || e.references.length > 20) throw new TypeError("Invalid references");
          out.references = e.references.map(r => {
            const ref = parseId(r);
            if (!ref || ref.namespace === NAMESPACES.custom) throw new RangeError("Invalid reference: " + String(r).slice(0, 80));
            return { namespace: ref.namespace, ...inner(ref.kind, ref.id) };
          });
        }
        return out;
      } catch (err) { throw new Error(`entry ${i + 1}${e && typeof e.id === "string" ? ` (${e.id.slice(0, 60)})` : ""}: ${err.message}`); }
    });
    return pack("campaign", NAMESPACES.campaign, entries, { campaignId: NAMESPACES.campaign, ...(raw.license != null ? { license: raw.license } : {}) });
  }
  // The campaign's collection (content/collection.json): its things and rules under the 5e category they belong to, for the same
  // pack. What an entry stands in for (`replaces`: a plain item of rules-catalog.json) is named in `replaced`: it is in no list any
  // more, and still found by whoever has it. A rule that stands in for an item is listed with the rules ("ability").
  const FROM_COLLECTION = { "magic-item": "magic-item", item: "item", weapon: "weapon", armor: "armor", feat: "feat", spell: "spell" };
  function collectionEntries(raw, has = () => false) {
    if (typeof raw === "string") { if (!raw.trim()) return null; raw = JSON.parse(raw); }
    if (raw == null) return null;
    if (typeof raw !== "object" || Array.isArray(raw) || !Array.isArray(raw.entries)) throw new TypeError("entries must be a list");
    const entries = [], replaced = new Set();
    for (const e of raw.entries.slice(0, LIMITS.packEntries)) {
      if (!e || typeof e !== "object" || !e.data || typeof e.data !== "object" || typeof e.id !== "string" || !LOCAL_ID.test(e.id)) continue;
      const stands = [e.data.replaces].flat().filter(r => typeof r === "string").map(r => r.split(":").slice(-2).join(":"));
      const kind = Object.hasOwn(FROM_COLLECTION, e.kind) ? FROM_COLLECTION[e.kind] : e.kind === "mechanic" && stands.length ? "ability" : null;
      if (!kind || has(kind, e.id)) continue;
      let clean; try { clean = cleanEntry({ ...e.data, kind, name: e.name, text: e.data.text, dmOnly: e.dmOnly === true }, false, LIMITS.packText); } catch { continue; }
      entries.push(packEntry(clean, e.id)); for (const r of stands) replaced.add(r);
    }
    return { entries, replaced };
  }
  // homebrew: installed entries in the shape this list has, by namespace (homebrew-kinds.js has already checked every value).
  const homebrewPacks = groups => Object.entries(groups || {}).map(([namespace, entries]) => pack("local", namespace,
    entries.map(({ id, collection, ...e }) => packEntry(e, id, collection ? { collection } : {}))));
  const customPack = list => pack("local", NAMESPACES.custom, list.map(({ id, creator, ...e }) => packEntry(e, id, { creator })));

  // ---------- custom entries ----------
  // Stored in the game state as a plain list: { id, kind, name, text, creator, dmOnly?, ...structured fields }.
  // WHO MAY CHANGE CUSTOM ENTRIES. This is the whole policy, in one place:
  // the DM may add, edit and remove any entry; a player may add entries and may edit or remove only their own.
  function mayChangeCustom({ op, dm, who, entry }) {
    if (dm) return true;
    if (op === "add") return true;
    return !!entry && entry.creator === who;
  }
  const actorOf = a => ({ dm: !!(a && a.dm), who: String((a && a.who) || "Someone").slice(0, LIMITS.creator) });
  function storedEntry(raw, kind) { // what a person typed, made safe; only kinds people may add
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("An entry is required");
    if (!CUSTOM_KINDS.includes(kind)) throw new RangeError("Custom entries can be: " + CUSTOM_KINDS.join(", "));
    return cleanEntry({ ...raw, kind }, false, LIMITS.text);
  }
  const sameName = (list, e, except) => list.some(x => x !== except && x.kind === e.kind && x.name.toLowerCase() === e.name.toLowerCase());
  function findCustom(list, id) {
    const at = parseId(id);
    return at && at.namespace === NAMESPACES.custom ? list.find(e => e.id === at.id && e.kind === at.kind) : undefined;
  }
  function newId(list, name) {
    const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "entry";
    for (;;) {
      const id = slug + "-" + Math.random().toString(36).slice(2, 8).padEnd(6, "0");
      if (!list.some(e => e.id === id)) return id;
    }
  }
  // Each of the three changes `list` in place and returns the stored entry (customRemove: the entry removed), or throws.
  function customAdd(list, raw, actor) {
    const { dm, who } = actorOf(actor);
    if (!mayChangeCustom({ op: "add", dm, who, entry: null })) throw new Error("Not allowed to add custom entries");
    const e = storedEntry(raw, raw && raw.kind);
    if (list.length >= LIMITS.custom) throw new RangeError("The custom list is full (" + LIMITS.custom + " entries)");
    if (!dm && list.filter(x => x.creator === who).length >= LIMITS.customPerPlayer) throw new RangeError("You have reached the limit of " + LIMITS.customPerPlayer + " custom entries");
    if (sameName(list, e)) throw new RangeError(`A custom ${LABELS[e.kind].toLowerCase()} with that name already exists`);
    if (!dm) delete e.dmOnly; // only the DM hides an entry
    const stored = { id: newId(list, e.name), ...e, creator: who };
    list.push(stored);
    return stored;
  }
  // `raw` replaces the entry's name, text and structured fields; its id, kind and creator are kept.
  function customEdit(list, id, raw, actor) {
    const { dm, who } = actorOf(actor), old = findCustom(list, id);
    if (!old) throw new Error("No such custom entry");
    if (!mayChangeCustom({ op: "edit", dm, who, entry: old })) throw new Error("Only the DM or the person who added this entry can change it");
    const e = storedEntry(raw, old.kind);
    if (sameName(list, e, old)) throw new RangeError(`A custom ${LABELS[e.kind].toLowerCase()} with that name already exists`);
    if (!dm) { delete e.dmOnly; if (old.dmOnly) e.dmOnly = true; }
    const stored = { id: old.id, ...e, creator: old.creator };
    list[list.indexOf(old)] = stored;
    return stored;
  }
  function customRemove(list, id, actor) {
    const { dm, who } = actorOf(actor), old = findCustom(list, id);
    if (!old) throw new Error("No such custom entry");
    if (!mayChangeCustom({ op: "remove", dm, who, entry: old })) throw new Error("Only the DM or the person who added this entry can remove it");
    list.splice(list.indexOf(old), 1);
    return old;
  }
  // A list read back from a saved state: entries that are no longer valid are left out, the rest come back in the stored shape.
  function cleanStored(list) {
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      if (out.length >= LIMITS.custom) break;
      try {
        const e = storedEntry(raw, raw && raw.kind);
        if (typeof raw.id !== "string" || !LOCAL_ID.test(raw.id) || out.some(x => x.id === raw.id) || sameName(out, e)) continue;
        out.push({ id: raw.id, ...e, creator: String(raw.creator || "Someone").slice(0, LIMITS.creator) });
      } catch {}
    }
    return out;
  }

  // ---------- the merged catalog ----------
  // srd: the SRD files (see srdPack). campaign: the campaign pack, parsed or as text, or nothing. custom: the stored custom list.
  // homebrew: { "hb-...": [entries] }. Left out whole, and named in `warnings`, when it does not fit.
  // A campaign pack that is malformed, or that does not fit with the rest (a duplicate id, a reference to nothing, a
  // player-visible entry that references a DM-only one), is left out whole and named in `warnings`; the catalog is still built.
  function createRulesCatalog({ srd, campaign = null, collection = null, custom = [], homebrew = null } = {}) {
    const warnings = [], core = srdPack(srd), local = customPack(cleanStored(custom));
    let camp = null, brews = homebrewPacks(homebrew);
    if (brews.length) try { ContentCatalog.createCatalog([core, ...brews], { includeLocal: true }); }
    catch (e) { brews = []; warnings.push("Installed homebrew left out: " + e.message); }
    try { camp = campaignPack(campaign); } catch (e) { warnings.push("Campaign rules catalog rejected: " + e.message); }
    const known = camp;
    try {
      const more = collectionEntries(collection, (kind, id) => !!camp && camp.entries.some(e => { const at = inner(kind, id); return e.kind === at.kind && e.id === at.id; }));
      if (more && more.entries.length) {
        const old = (camp ? camp.entries : []).map(e => (more.replaced.has(publicId({ ...e, namespace: NAMESPACES.campaign }).split(":").slice(1).join(":")) ? { ...e, data: { ...e.data, replaced: true } } : e));
        camp = pack("campaign", NAMESPACES.campaign, [...old, ...more.entries], { campaignId: NAMESPACES.campaign, ...(camp && camp.license != null ? { license: camp.license } : {}) });
      }
    } catch (e) { warnings.push("Campaign collection left out of the lists: " + e.message); }
    const make = packs => ContentCatalog.createCatalog(packs.filter(Boolean), { campaignId: NAMESPACES.campaign, includeLocal: true });
    let catalog, campaignLoaded = !!camp;
    try {
      try { catalog = make([core, camp, local, ...brews]); }
      catch (e) { if (camp === known) throw e; camp = known; campaignLoaded = !!camp; catalog = make([core, camp, local, ...brews]); warnings.push("Campaign collection left out of the lists: " + e.message); }
    } catch (e) {
      if (!camp) throw e;
      campaignLoaded = false;
      catalog = make([core, local, ...brews]); // throws only if the fault was not the campaign pack's
      warnings.push("Campaign rules catalog rejected: " + e.message);
    }
    const role = r => r === "dm" ? "dm" : "player";
    function show(e, text) {
      const out = { id: publicId(e), kind: e.data.kind, name: e.name, source: e.namespace.startsWith("hb-") ? "homebrew" : SOURCES[e.source], ...e.data.fields };
      if (e.visibility === "dm") out.dmOnly = true;
      if (e.data.replaced) out.replaced = true;
      if (e.data.creator) out.creator = e.data.creator;
      if (e.data.collection) out.collection = { ...e.data.collection };
      // by: whose homebrew it is, as the lists say it. What was made in the builders here has no other name than homebrew.
      const by = out.source === "homebrew" && e.namespace !== "hb-homebrew-builder" && e.data.collection && e.data.collection.author;
      if (by && by !== "Unknown author") out.by = by;
      if (text === "own" ? out.source !== "srd" : text) out.text = e.data.text;
      return out;
    }
    const ofKind = (kind, r) => catalog.list({ kind: inner(kind, "x").kind, role: role(r) }).filter(e => e.data.kind === kind);
    // The options of one kind, sorted by name: { id, kind, name, source, ...structured fields }, plus dmOnly: true on entries
    // only the DM sees and creator on custom entries. Descriptions are left out unless text is asked for
    // ("own": only of what is not from the free rules, whose text everybody has in the files).
    // replaced: also what another entry of the campaign stands in for, marked `replaced`.
    function list(kind, { role: r = "player", text = false, replaced = false } = {}) {
      if (!KINDS.includes(kind)) throw new RangeError("Unknown kind: " + String(kind).slice(0, 40));
      return ofKind(kind, r).filter(e => replaced || !e.data.replaced).map(e => show(e, text));
    }
    // One entry with its description, or null when there is none or this role may not see it.
    function get(id, { role: r = "player" } = {}) {
      const at = parseId(id); if (!at) return null;
      const where = inner(at.kind, at.id), e = catalog.get([at.namespace, where.kind, where.id].join(":"), { role: role(r) });
      return e && e.data.kind === at.kind ? show(e, true) : null;
    }
    // Every kind with its label, how many options this role sees, and whether people may add their own.
    function kinds({ role: r = "player" } = {}) {
      return KINDS.map(kind => ({ kind, label: LABELS[kind], count: ofKind(kind, r).filter(e => !e.data.replaced).length, custom: CUSTOM_KINDS.includes(kind) }));
    }
    return { list, get, kinds, warnings, campaignLoaded };
  }

  const api = { KINDS, CUSTOM_KINDS, LABELS, NAMESPACES, LIMITS, FIELDS, srdPack, campaignPack, createRulesCatalog, parseId,
    mayChangeCustom, customAdd, customEdit, customRemove, cleanStored };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RulesCatalog = api;
})(this);
