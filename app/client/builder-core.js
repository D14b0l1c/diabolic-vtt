// Diabolic VTT - the guided character builder: what there is to choose at each step, and how a choice changes the build record.
// Pure helpers: no page, no network. The rules come from the engine modules (globalThis.DiabolicEngine in the browser, see
// /engine/bundle.js); the option lists of weapons, spells and so on come from the rules catalog. Hints are our own wording.
(function (root) {
  "use strict";
  const node = typeof module === "object" && module && module.exports;
  const nodeEngine = node ? { rulesets: require("../engine/rulesets.js"), races: require("../engine/races-2014.js"), classes: require("../engine/classes-2014.js"), subclasses: require("../engine/subclasses-2014.js"),
    backgrounds: require("../engine/backgrounds-2014.js"), multiclass: require("../engine/multiclass-2014.js"), build: require("../engine/character-build.js"),
    options: require("../engine/class-options-2014.js"), spellcasting: require("../engine/spellcasting-2014.js"), derive: require("../engine/derive-sheet.js"),
    buildSheet: require("../engine/build-sheet.js") } : null;
  const E = () => nodeEngine || root.DiabolicEngine;

  const ABILS = [["str", "Strength"], ["dex", "Dexterity"], ["con", "Constitution"], ["int", "Intelligence"], ["wis", "Wisdom"], ["cha", "Charisma"]];
  const ABIL_NAME = Object.fromEntries(ABILS);
  const KEYS = ABILS.map(a => a[0]);
  const STANDARD = [15, 14, 13, 12, 10, 8];
  const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }, POINTS = 27;
  // where the standard scores go for a class when the player has not placed them: highest first
  const ABILITY_ORDER = { barbarian: "str con dex wis cha int", bard: "cha dex con wis int str", cleric: "wis con str cha dex int", druid: "wis con dex int cha str",
    fighter: "str con dex wis cha int", monk: "dex wis con str cha int", paladin: "str cha con wis dex int", ranger: "dex wis con str int cha",
    rogue: "dex cha con int wis str", sorcerer: "cha con dex wis int str", warlock: "cha con dex wis int str", wizard: "int con dex wis cha str" };
  const RACE_KINDS = ["ability", "skill", "language", "tool", "ancestry", "wizardCantrip"];
  const RACE_LABEL = { ability: "Ability scores to raise by 1", skill: "Skills from your race", language: "Extra language", tool: "Tool your people taught you",
    ancestry: "Dragon ancestor", wizardCantrip: "Wizard cantrip from your race" };
  const STEPS = [["race", "Race"], ["class", "Class and level"], ["background", "Background"], ["abilities", "Ability scores"], ["skills", "Skills, tools and languages"],
    ["options", "Class options"], ["improvements", "Ability improvements and feats"], ["hp", "Hit points"], ["equipment", "Equipment"], ["spells", "Spells"], ["review", "Review and save"]];
  // our own one-line summaries of the SRD options (numbers as the engine applies them)
  const OPTION_HINTS = {
    archery: "+2 to hit with bows, crossbows and other ranged weapons", defense: "+1 Armor Class while you wear armor",
    dueling: "+2 damage with a one-handed weapon when your other hand holds no weapon", "great-weapon-fighting": "Reroll a 1 or 2 on damage dice with a two-handed weapon",
    protection: "With a shield, use your reaction to make an attack against a friend next to you harder", "two-weapon-fighting": "Add your ability modifier to the damage of your off-hand attack",
    chain: "A familiar that can take special forms", blade: "Call a magic weapon to your hand", tome: "A book with three extra cantrips from any class",
  };
  const WARNING_STEP = [[/^race-/, "race"], [/^(subclass-|multiclass-)/, "class"], [/^background-|^too-many-background/, "background"], [/^(asi-|feat-)/, "improvements"],
    [/^(skill-|too-many-skills|too-many-tools|expertise-)/, "skills"], [/^(too-many-options|option-|fighting-style-|invocation-)/, "options"], [/^hp-/, "hp"],
    [/^(armor-|shield-|hands-|item-|too-many-attuned|not-attuned|attunement-|monk-armor|barbarian-heavy)/, "equipment"], [/^(spell-|too-many-cantrips|too-many-spells)/, "spells"]];

  const arr = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const uniq = list => [...new Set(list)];
  const clone = v => JSON.parse(JSON.stringify(v));
  const title = id => String(id).split("-").map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
  const className = id => (E().classes.local(id) || { name: title(id) }).name; // (the id of a homebrew class is no name; it is known within its build)
  const slug = s => String(s).toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "entry";
  // a bonus with its sign, for a page: always a number, whatever was handed in
  const signed = n => { const v = typeof n === "number" && Number.isFinite(n) ? n : 0; return (v >= 0 ? "+" : "") + v; };
  const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const mod = score => Math.floor((score - 10) / 2);
  // A rules-catalog option is named in a build by the SRD file's own id ("longsword"), or in full when it is the campaign's or
  // the table's own ("custom:weapon:moon-blade-k3x9q1").
  const refOf = option => (option.source === "srd" || /^srd-5-1:/.test(option.id) ? String(option.id).split(":").pop() : option.id);
  // An installed entry's own id has its collection in it, so that two collections may both have a "sailor".
  const localId = id => { const [space, , own] = String(id).split(":"); return own === undefined ? String(id) : /^hb-/.test(space) && (space + "-" + own).length <= 80 ? space + "-" + own : own; };
  // what an entry says and the app does not work out, for the hint beside it
  const manualHint = o => (arr(o.manual).length ? "not worked out by the app: " + o.manual.join("; ") : "");
  const withManual = (hint, o) => [hint, manualHint(o)].filter(Boolean).join(" · ");

  // A class made at home is known only while the build that carries it is worked on (engine/homebrew-class.js): every function
  // below that takes a build first is wrapped in this where it is handed out.
  const within = (build, fn) => E().classes.within(build, fn);
  const scoped = fn => (build, ...rest) => within(build, () => fn(build, ...rest));

  // ---------- a new build, and deriving ----------
  // build: the hero's, which carries the class when it is one made at home
  function suggestAbilities(classId, build) {
    const own = build && within(build, () => E().classes.local(classId) && E().classes.getClass(classId));
    const order = own ? uniq([own.spellAbility, ...own.saves, "con", "dex", ...KEYS].filter(Boolean)) : (ABILITY_ORDER[classId] || ABILITY_ORDER.fighter).split(" ");
    return Object.fromEntries(KEYS.map(k => [k, STANDARD[order.indexOf(k)]]));
  }
  function newBuild(classId = "fighter") {
    return { version: 1, ruleset: E().rulesets.DEFAULT, race: { id: "human" }, backgroundId: null, baseAbilities: suggestAbilities(classId), abilityMethod: "standard",
      advancement: [{ classId }], subclasses: {}, choices: { skills: {}, tools: {}, options: {} }, equipment: [], spells: [] };
  }
  // { derived } or { error }: a build the engine cannot read gives a message, never an exception
  function derive(build, catalogs) {
    try { return { derived: E().derive.deriveSheet(build, catalogs || {}) }; } catch (e) { return { error: e.message }; }
  }
  const emptyContext = () => ({ catalogs: {}, lists: {} });

  // ---------- race ----------
  const hintCache = new Map();
  function raceFacts(race) { // what a race gives, read off a derived sheet with every score at 10
    const d = E().derive.deriveSheet({ version: 1, ruleset: E().rulesets.DEFAULT, race, baseAbilities: Object.fromEntries(KEYS.map(k => [k, 10])), advancement: [{ classId: "fighter" }] }, {});
    const bonus = KEYS.filter(k => d.abilities[k].permanent !== 10).map(k => signed(d.abilities[k].permanent - 10) + " " + ABIL_NAME[k]);
    const traits = d.features.filter(f => f.source === "race").map(f => f.name);
    return [bonus.join(", "), "speed " + d.speed + " ft.", d.size, d.senses.darkvision ? "sees in the dark " + d.senses.darkvision + " ft." : "", "speaks " + d.languages.join(", "),
      d.resistances.length ? "resists " + d.resistances.join(", ") : "", traits.length ? "traits: " + traits.join(", ") : ""].filter(Boolean).join(" · ");
  }
  function raceHint(id, subraceId) {
    const key = id + "/" + (subraceId || "");
    if (!hintCache.has(key)) { let text = ""; try { text = raceFacts({ id, subraceId: subraceId || null }); } catch {} hintCache.set(key, text); }
    return hintCache.get(key);
  }
  // a campaign or custom race entry of the rules catalog, as the engine's race.custom
  function raceCustomFrom(o) {
    const out = { name: o.name };
    for (const k of ["size", "speed", "darkvision", "languages", "skills", "tools", "weapons", "resistances", "traits", "hpPerLevel"]) if (o[k] !== undefined) out[k] = clone(o[k]);
    if (o.abilityBonus) out.bonuses = clone(o.abilityBonus);
    return out;
  }
  function raceOptions(ctx) {
    const srd = E().races.listRaces().map(r => ({ id: r.id, name: r.name, source: "srd", hint: raceHint(r.id, r.subraces[0] && r.subraces[0].id), subraces: r.subraces }));
    const extra = arr(obj(ctx.lists).race).filter(o => o.source !== "srd").map(o => {
      let hint = ""; try { hint = raceFacts({ id: localId(o.id), custom: raceCustomFrom(o) }); } catch {}
      return { id: o.id, name: o.name, source: o.source, by: o.by, hint: withManual(hint, o), entry: o };
    });
    return [...srd, ...extra];
  }
  function setRace(b, id, ctx) {
    const o = raceOptions(ctx).find(x => x.id === id);
    if (!o) throw new RangeError("Unknown race");
    b.race = o.entry ? { id: localId(o.id), ref: o.id, custom: raceCustomFrom(o.entry) } : { id: o.id, subraceId: o.subraces.length ? o.subraces[0].id : null };
    return b;
  }

  // ---------- classes and levels ----------
  // which scores of 13 a class asks of a multiclass character, found by asking the engine: [["str"], ["dex"]] reads "Strength or Dexterity"
  function multiclassNeeds(classId) {
    const q = keys => E().multiclass.qualifies(classId, Object.fromEntries(KEYS.map(k => [k, keys.includes(k) ? 13 : 1])));
    const singles = KEYS.filter(k => q([k]));
    return singles.length ? singles.map(k => [k]) : KEYS.flatMap((a, i) => KEYS.slice(i + 1).filter(b => q([a, b])).map(b => [a, b]));
  }
  const needsText = classId => multiclassNeeds(classId).map(g => g.map(k => ABIL_NAME[k] + " 13").join(" and ")).join(", or ");
  function classHint(id, build) {
    const c = within(build, () => E().classes.getClass(id));
    return ["d" + c.hitDie + " hit die", "good saves: " + c.saves.map(k => ABIL_NAME[k]).join(" and "), "armor: " + (c.armor.join(", ") || "none"), c.skillCount + " skills",
      c.spellAbility ? "casts spells with " + ABIL_NAME[c.spellAbility] : "no spells"].join(" · ");
  }
  const ownClass = b => arr(obj(b && b.custom).classes)[0] || null;
  // The homebrew classes of the game. The one the hero has goes by its own short id, whatever version the game uses now.
  function homebrewClasses(build, ctx) {
    const mine = ownClass(build), out = [];
    if (mine) out.push({ id: mine.id, name: mine.name, taken: true, copy: mine, by: byRef(ctx, "class", mine.ref) });
    for (const o of arr(obj(ctx && ctx.lists).class)) {
      if (o.source !== "homebrew" || o.subclassOf || (mine && mine.ref === o.id)) continue;
      const copy = E().classes.fromEntry(o);
      if (copy) out.push({ id: o.id, name: o.name, taken: false, copy, entry: o, by: o.by });
    }
    return out;
  }
  // every class, for the first pick or for "add a class". `warning` is advice only: the choice is never blocked. `alone`: a
  // class made at home, or any other beside one, which is not offered as a second class.
  function classOptions(build, derived, ctx) {
    const have = E().build.summarizeBuild(build).classes.map(c => c.id);
    const scores = Object.fromEntries(KEYS.map(k => [k, derived.abilities[k].permanent]));
    const beside = !!ownClass(build);
    const homebrew = homebrewClasses(build, ctx).map(c => ({ id: c.id, name: c.name + " (" + (c.by || "homebrew") + ")", hint: withManual(classHint(c.copy.id, { custom: { classes: [c.copy] } }), c.entry || {}), taken: c.taken, alone: true, warning: "" }));
    return [...E().classes.listClasses().map(c => {
      const short = [...have, c.id].filter((id, i, all) => all.indexOf(id) === i && !E().multiclass.qualifies(id, scores));
      return { id: c.id, name: c.name, hint: classHint(c.id), taken: have.includes(c.id), ...(beside ? { alone: true } : {}),
        warning: !have.includes(c.id) && short.length ? "The multiclass rules ask for " + short.map(id => needsText(id) + " (" + title(id) + ")").join("; ") + ". Check with your DM first." : "" };
    }), ...homebrew];
  }
  function classRows(build, derived) {
    const at = id => { const n = E().subclasses.unlockOf(id); return Number.isFinite(n) ? n : 0; };
    return derived.classes.map((c, i) => ({ classId: c.id, name: c.name, level: c.level, hitDie: c.hitDie, first: i === 0, subclassName: c.subclassName, subclassAt: at(c.id) }));
  }
  function pruneClass(b, classId) {
    if (b.advancement.some(e => e.classId === classId)) return b;
    if (ownClass(b) && ownClass(b).id === classId) delete b.custom.classes;
    if (b.subclasses) delete b.subclasses[classId];
    for (const part of ["skills", "tools", "options"]) if (obj(b.choices)[part]) delete b.choices[part][classId];
    b.spells = arr(b.spells).filter(s => !(s && typeof s === "object" && s.classId === classId));
    return b;
  }
  function addLevel(build, classId) {
    E().classes.getClass(classId);
    if (ownClass(build) && ownClass(build).id !== classId) throw new RangeError("A homebrew class cannot be combined with another class yet");
    if (build.advancement.length >= 20) throw new RangeError("A character stops at level 20");
    const b = clone(build); b.advancement.push({ classId }); return b;
  }
  // takes away the last level gained in that class, with its hit point roll and its ability improvement or feat
  function removeLevel(build, classId) {
    if (build.advancement.length <= 1) throw new RangeError("A character has at least one level");
    const b = clone(build), i = b.advancement.map(e => e.classId).lastIndexOf(classId);
    if (i < 0) return b;
    b.advancement.splice(i, 1);
    return pruneClass(b, classId);
  }
  // swaps one class for another in every level (used for the first pick, before anything else hangs on it)
  function changeClass(build, from, to, ctx) {
    const made = homebrewClasses(build, ctx).find(c => c.id === to && !c.taken);
    if (made) to = made.copy.id; else E().classes.getClass(to);
    if (!made && (from === to || build.advancement.some(e => e.classId === to))) return build;
    if (made && new Set(build.advancement.map(e => e.classId)).size > 1) throw new RangeError("A homebrew class cannot be combined with another class yet");
    const b = clone(build), fresh = b.abilityMethod === "standard" && b.advancement[0].classId === from && JSON.stringify(b.baseAbilities) === JSON.stringify(suggestAbilities(from, build));
    for (const e of b.advancement) if (e.classId === from) { e.classId = to; delete e.hpRoll; delete e.asi; delete e.feat; }
    if (from !== to) pruneClass(b, from);
    if (made) { b.custom = obj(b.custom); b.custom.classes = [made.copy]; }
    if (fresh) b.baseAbilities = suggestAbilities(to, b);
    return b;
  }

  // ---------- subclass and background ----------
  const featureHint = features => Object.entries(obj(features)).map(([level, names]) => "level " + level + ": " + names.join(", ")).join(" · ");
  // where a thing the build brought along is from: its ref says so (a choice in the list is told as "homebrew" before it is taken, so after it too)
  const ownSource = d => (/^hb-/.test(String((d && d.ref) || "")) ? "homebrew" : /^campaign:/.test(String((d && d.ref) || "")) ? "campaign" : "custom");
  // whose homebrew something a build brought along is, when the game still lists it
  const byRef = (ctx, kind, ref) => (ref ? obj(arr(obj(obj(ctx).lists)[kind]).find(o => o.id === ref)).by : undefined);
  function subclassDef(entry, classId) { // a rules-catalog "class" entry with subclassOf, in the shape subclasses-2014.js accepts
    const unlock = E().subclasses.unlockOf(classId), features = {};
    for (const f of arr(entry.featuresByLevel)) if (f && Number.isInteger(f.level) && f.level >= unlock && f.level <= 20 && f.name) (features[f.level] = features[f.level] || []).push(String(f.name).slice(0, 120));
    if (!features[unlock]) features[unlock] = [entry.name];
    return { id: localId(entry.id), ref: entry.id, classId, name: String(entry.name).slice(0, 100), features };
  }
  function subclassOptions(build, classId, ctx) {
    const own = arr(obj(build.custom).subclasses).filter(d => d && d.classId === classId);
    let list;
    try { list = E().subclasses.createCatalog(own).list(classId); } catch { list = E().subclasses.createCatalog().list(classId); }
    const out = list.map(s => ({ id: s.id, name: s.name, source: s.source === "srd-5.1" ? "srd" : E().classes.local(classId) && !own.some(d => d.id === s.id) ? "homebrew" : ownSource(own.find(d => d.id === s.id)), by: byRef(ctx, "class", obj(own.find(d => d.id === s.id)).ref), hint: featureHint(s.features) }));
    for (const o of arr(obj(ctx.lists).class)) if (o.source !== "srd" && o.subclassOf === classId && !out.some(x => x.id === localId(o.id)))
      out.push({ id: o.id, name: o.name, source: o.source, by: o.by, hint: withManual(featureHint(subclassDef(o, classId).features), o), entry: o });
    return out;
  }
  function setSubclass(b, classId, id, ctx) {
    b.subclasses = obj(b.subclasses);
    if (!id) { delete b.subclasses[classId]; return b; }
    const o = subclassOptions(b, classId, ctx).find(x => x.id === id);
    if (!o) throw new RangeError("Unknown subclass");
    if (o.entry) {
      const def = subclassDef(o.entry, classId), custom = b.custom = obj(b.custom);
      custom.subclasses = [...arr(custom.subclasses).filter(d => !(d && d.id === def.id && d.classId === classId)), def];
    }
    b.subclasses[classId] = localId(o.id);
    return b;
  }
  const toolIds = ctx => arr(obj(ctx.catalogs).tools).map(t => t.id);
  function backgroundDef(entry) { // a rules-catalog background entry, in the shape backgrounds-2014.js accepts: two skills, two tools or languages
    const skills = uniq(arr(entry.skills)).filter(s => E().derive.SKILLS[s]).slice(0, 2);
    if (skills.length !== 2) return null;
    const toolChoices = Math.max(0, Math.min(2, Number.isInteger(entry.toolChoices) ? entry.toolChoices : 2 - (Number.isInteger(entry.languageChoices) ? entry.languageChoices : 2)));
    const feature = String(entry.feature || entry.name + " feature").slice(0, 120);
    return { id: localId(entry.id), ref: entry.id, name: String(entry.name).slice(0, 100), skills, tools: [], toolChoices, languageChoices: 2 - toolChoices, feature: { id: slug(feature), name: feature }, equipment: [], gold: 0 };
  }
  const backgroundHint = d => ["skills: " + d.skills.join(", "), d.languageChoices ? d.languageChoices + " language" + (d.languageChoices > 1 ? "s" : "") + " of your choice" : "",
    d.toolChoices ? d.toolChoices + " tool" + (d.toolChoices > 1 ? "s" : "") + " of your choice" : "", d.tools.length ? "tools: " + d.tools.map(title).join(", ") : "", "feature: " + d.feature.name].filter(Boolean).join(" · ");
  function backgroundList(build, ctx) {
    const own = arr(obj(build.custom).backgrounds), make = local => E().backgrounds.createBackgroundCatalog({ local, tools: toolIds(ctx), languages: LANGUAGES() }).list();
    try { return make(own); } catch { return make([]); }
  }
  const LANGUAGES = () => ["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc", "Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", "Primordial", "Sylvan", "Undercommon"];
  function backgroundOptions(build, ctx) {
    const carried = id => arr(obj(build.custom).backgrounds).find(x => x && x.id === id);
    const out = backgroundList(build, ctx).map(d => ({ id: d.id, name: d.name, source: d.id === "acolyte" ? "srd" : ownSource(carried(d.id)), by: byRef(ctx, "background", obj(carried(d.id)).ref), hint: backgroundHint(d) }));
    for (const o of arr(obj(ctx.lists).background)) {
      if (o.source === "srd" || out.some(x => x.id === localId(o.id))) continue;
      const def = backgroundDef(o);
      if (def) out.push({ id: o.id, name: o.name, source: o.source, by: o.by, hint: withManual(backgroundHint(def), o), entry: o });
    }
    return out;
  }
  function setBackground(b, id, ctx) {
    if (!id) { b.backgroundId = null; b.background = {}; return b; }
    const o = backgroundOptions(b, ctx).find(x => x.id === id);
    if (!o) throw new RangeError("Unknown background");
    if (o.entry) {
      const def = backgroundDef(o.entry), custom = b.custom = obj(b.custom);
      custom.backgrounds = [...arr(custom.backgrounds).filter(d => !(d && d.id === def.id)), def];
    }
    b.backgroundId = localId(o.id); b.background = {};
    return b;
  }

  // ---------- every list a character picks from ----------
  // One group per choice: { key, step, label, help, count, chosen, missing, options: [{ id, name, hint, disabled, why }], custom }.
  // count 1 is a drop-down, more is a checklist; `custom` names the rules-catalog kind "Add your own" creates. setChoice(build,
  // key, values) is the one way a group's choice is written into the build.
  function groups(build, derived, context) {
    const ctx = context || emptyContext(), cat = obj(ctx.catalogs), b = build, out = [];
    const pendingOf = (source, kind) => derived.pending.filter(p => p.source === source && p.kind === kind).reduce((n, p) => n + p.count, 0);
    const skills = derived.proficiencies.skills, skillNames = Object.keys(skills), known = derived.languages;
    const add = g => { const x = { help: "", chosen: [], options: [], custom: null, ...g }; if (x.missing === undefined) x.missing = x.count == null ? 0 : Math.max(0, x.count - x.chosen.length); out.push(x); };
    const skillPool = (pool, chosen) => pool.map(n => ({ id: n, name: n, hint: ABIL_NAME[skills[n].ability], disabled: skills[n].proficient && !chosen.includes(n), why: "you already have this skill" }));
    const languagePool = chosen => uniq([...LANGUAGES(), ...chosen]).map(n => ({ id: n, name: n, disabled: known.includes(n) && !chosen.includes(n), why: "you already speak it" }));
    const toolPool = (match, chosen) => arr(cat.tools).filter(match).map(t => ({ id: t.id, name: t.name, hint: t.group || "",
      disabled: derived.proficiencies.tools.some(x => x.id === t.id) && !chosen.includes(t.id), why: "you already have this tool" }));

    // race
    const raceList = raceOptions(ctx);
    add({ key: "race", step: "race", label: "Race", count: 1, chosen: [b.race.ref || b.race.id], options: raceList, custom: "race", missing: 0,
      help: "Your hero's people. A race gives ability bonuses, a walking speed, languages and special traits." });
    const srdRace = b.race.custom ? null : raceList.find(r => r.source === "srd" && r.id === b.race.id);
    if (srdRace && srdRace.subraces.length) add({ key: "subrace", step: "race", label: "Subrace", count: 1, chosen: b.race.subraceId ? [b.race.subraceId] : [],
      options: srdRace.subraces.map(s => ({ id: s.id, name: s.name, hint: raceHint(srdRace.id, s.id) })) });
    if (srdRace) for (const kind of RACE_KINDS) {
      const chosen = arr(obj(b.race.choices)[kind]).filter(x => typeof x === "string"), need = pendingOf("race", kind);
      if (!chosen.length && !need) continue;
      const options = kind === "ability" ? KEYS.filter(k => k !== "cha").map(k => ({ id: k, name: ABIL_NAME[k] }))
        : kind === "skill" ? skillPool(skillNames, chosen)
        : kind === "language" ? languagePool(chosen)
        : kind === "tool" ? ["smiths-tools", "brewers-supplies", "masons-tools"].map(id => ({ id, name: (arr(cat.tools).find(t => t.id === id) || {}).name || title(id) }))
        : kind === "ancestry" ? E().options.optionList("dragon-ancestor").map(o => ({ id: o.id, name: o.name, hint: o.damage + " breath and resistance" }))
        : arr(cat.spells).filter(s => s.level === 0 && arr(s.classes).includes("wizard")).map(s => ({ id: s.id, name: s.name, hint: s.school || "" }));
      const valid = chosen.filter(x => options.some(o => o.id === x));
      add({ key: "race." + kind, step: "race", label: RACE_LABEL[kind], count: valid.length + need, chosen: valid, options, missing: need });
    }

    // class: one subclass per class, once its level allows
    const unlockOf = E().subclasses.unlockOf, summary = E().build.summarizeBuild(b);
    for (const c of summary.classes) if (c.level >= unlockOf(c.id)) add({ key: "subclass:" + c.id, step: "class", label: className(c.id) + " subclass", count: 1,
      chosen: c.subclassId ? [c.subclassId] : [], options: subclassOptions(b, c.id, ctx), ...(E().classes.local(c.id) ? {} : { custom: "class", preset: { subclassOf: c.id } }),
      help: "Your " + className(c.id) + "'s specialty. It adds features as you gain levels." });

    // background
    const bg = obj(b.background), bgDef = b.backgroundId ? backgroundList(b, ctx).find(d => d.id === b.backgroundId) : null;
    add({ key: "background", step: "background", label: "Background", count: 1, chosen: b.backgroundId ? [b.backgroundId] : [], options: backgroundOptions(b, ctx), custom: "background",
      help: "What your hero did before adventuring. It gives two skills, and two languages or tools." });
    if (bgDef) {
      const taken = bgDef.skills.filter(s => skills[s] && skills[s].sources[0] !== "background"), swaps = arr(bg.skillReplacements).slice(0, taken.length);
      if (taken.length) add({ key: "background.skillReplacements", step: "background", label: "Instead of " + taken.join(" and "), count: taken.length, chosen: swaps, options: skillPool(skillNames, swaps),
        help: "You already have " + taken.join(" and ") + " from somewhere else, so pick any other skill instead." });
      if (bgDef.toolChoices) { const chosen = arr(bg.tools).slice(0, bgDef.toolChoices); add({ key: "background.tools", step: "background", label: "Background tools", count: bgDef.toolChoices, chosen, options: toolPool(() => true, chosen) }); }
      if (bgDef.languageChoices) { const chosen = arr(bg.languages).slice(0, bgDef.languageChoices); add({ key: "background.languages", step: "background", label: "Background languages", count: bgDef.languageChoices, chosen, options: languagePool(chosen) }); }
    }

    // skills and tools from each class
    summary.classes.forEach((c, i) => {
      const def = E().classes.getClass(c.id), grant = i === 0 ? null : E().multiclass.multiclassGrant(c.id);
      const count = i === 0 ? def.skillCount : grant.skillChoices || 0, pool = i === 0 || grant.skillPool !== "any" ? def.skills : skillNames;
      const chosen = arr(obj(obj(b.choices).skills)[c.id]).slice(0, count);
      if (count) add({ key: "skills:" + c.id, step: "skills", label: className(c.id) + " skills", count, chosen, options: skillPool(pool, chosen),
        help: "Skills you are trained in: you add your proficiency bonus (" + signed(derived.proficiencyBonus) + ") when you roll them." });
      const toolCount = i === 0 ? (def.toolChoice ? def.toolChoice.count : 0) : grant.instrumentChoices || 0;
      const instrumentsOnly = i > 0 || !def.toolChoice || def.toolChoice.category === "musical-instrument";
      const picked = arr(obj(obj(b.choices).tools)[c.id]).slice(0, toolCount);
      if (toolCount) add({ key: "tools:" + c.id, step: "skills", label: className(c.id) + (instrumentsOnly ? " musical instruments" : " tool or instrument"), count: toolCount, chosen: picked,
        options: toolPool(t => t.group === "Musical instrument" || (!instrumentsOnly && t.group === "Artisan's tools"), picked) });
    });
    const extra = arr(obj(b.choices).languages);
    add({ key: "languages", step: "skills", label: "More languages", count: null, optional: true, chosen: extra, options: languagePool(extra),
      help: "Only tick a language here when your DM gave it to you. Languages from your race, background and class are already counted." });

    // class options that have fallen due (fighting styles, expertise, metamagic, invocations and the rest)
    const styleElsewhere = classId => summary.classes.filter(c => c.id !== classId).flatMap(c => arr(obj(obj(obj(b.choices).options)[c.id])["fighting-style"]));
    for (const c of derived.classes) {
      const due = {}, feature = {};
      for (let l = 1; l <= c.level; l++) for (const p of E().options.optionsDueAt(c.id, l, c.subclassId)) { due[p.kind] = (due[p.kind] || 0) + p.count; feature[p.kind] = p.feature; }
      const picks = obj(obj(obj(b.choices).options)[c.id]);
      for (const [kind, count] of Object.entries(due)) {
        if (kind === "spell" || kind === "cantrip") continue; // chosen on the spells step
        const chosen = arr(picks[kind]).filter(x => typeof x === "string").slice(0, count);
        let options;
        if (E().options.optionKinds.includes(kind)) {
          const all = E().options.optionList(kind, kind === "fighting-style" ? { classId: c.id } : {});
          const cantrips = derived.spells.filter(s => s.level === 0).map(s => s.id), boon = arr(picks["pact-boon"])[0] || null;
          const open = kind === "eldritch-invocation" ? E().options.optionList(kind, { level: c.level, pactBoon: boon, cantrips }).map(o => o.id) : all.map(o => o.id);
          const elsewhere = kind === "fighting-style" ? styleElsewhere(c.id) : [];
          options = all.map(o => {
            const pre = obj(o.prerequisites), needs = [pre.level ? "warlock level " + pre.level : "", pre.pactBoon ? "Pact of the " + title(pre.pactBoon) : "", pre.cantrip ? "the " + title(pre.cantrip) + " cantrip" : ""].filter(Boolean);
            const hint = OPTION_HINTS[o.id] || (o.cost !== undefined ? "costs " + (o.cost === "spell-level" ? "sorcery points equal to the spell's level" : o.cost + " sorcery point" + (o.cost > 1 ? "s" : "")) : "")
              || (o.spell ? "lets you cast " + title(o.spell) : "") || (o.damage ? o.damage + " damage" : "") || (o.spells && !Array.isArray(o.spells) ? "circle spells: " + Object.values(o.spells).flat().map(title).join(", ") : "");
            const blocked = elsewhere.includes(o.id) ? "another of your classes already has this style" : !open.includes(o.id) ? "needs " + needs.join(" and ") : "";
            return { id: o.id, name: o.name, hint: [hint, needs.length ? "needs " + needs.join(" and ") : ""].filter(Boolean).join(" · "), disabled: !!blocked && !chosen.includes(o.id), why: blocked };
          });
        } else if (kind === "expertise") {
          const mine = new Set(chosen), other = summary.classes.filter(x => x.id !== c.id).flatMap(x => arr(obj(obj(obj(b.choices).options)[x.id]).expertise));
          if (!skillNames.some(n => skills[n].proficient)) feature[kind + ":help"] = "Choose your skills first: you double the bonus of skills you are trained in.";
          options = skillNames.filter(n => skills[n].proficient).map(n => ({ id: n, name: n, hint: "double proficiency bonus", disabled: other.includes(n) && !mine.has(n), why: "already doubled" }));
          if (c.id === "rogue") options.push({ id: "thieves-tools", name: "Thieves' tools", hint: "double proficiency bonus" });
        } else if (kind === "skill") options = skillPool(skillNames, chosen);
        else if (kind === "language") options = languagePool(chosen);
        else options = chosen.map(id => ({ id, name: title(id) }));
        add({ key: "option:" + c.id + ":" + kind, step: "options", label: (feature[kind] || title(kind)) + " (" + c.name + ")", count, chosen, options,
          help: feature[kind + ":help"] || (count > 1 ? "Pick " + count + "." : "") });
      }
    }
    return out;
  }
  function setChoice(build, key, values, context) {
    const ctx = context || emptyContext(), b = clone(build), v = uniq(arr(values).filter(x => typeof x === "string" && x)), [head, a, k] = key.split(":");
    if (key === "race") return setRace(b, v[0], ctx);
    if (key === "subrace") { b.race.subraceId = v[0] || null; delete b.race.choices; return b; }
    if (key.startsWith("race.")) { b.race.choices = obj(b.race.choices); b.race.choices[key.slice(5)] = v; return b; }
    if (head === "subclass") return setSubclass(b, a, v[0], ctx);
    if (key === "background") return setBackground(b, v[0], ctx);
    if (key.startsWith("background.")) { b.background = obj(b.background); b.background[key.slice(11)] = v; return b; }
    b.choices = obj(b.choices);
    if (head === "skills" || head === "tools") { b.choices[head] = obj(b.choices[head]); b.choices[head][a] = v; return b; }
    if (key === "languages") { b.choices.languages = v; return b; }
    if (head === "option" && a && k) { const o = b.choices.options = obj(b.choices.options); o[a] = obj(o[a]); o[a][k] = v; return b; }
    throw new RangeError("Unknown choice: " + key);
  }
  // ticks or unticks one option of a group, never past the group's count; a drop-down replaces its one choice
  function toggle(build, group, id, on, ctx) {
    let next = group.chosen.filter(x => x !== id);
    if (on) next = group.count === 1 ? [id] : [...next, id];
    if (group.count != null && next.length > group.count) return build;
    return setChoice(build, group.key, next, ctx);
  }

  // ---------- ability scores ----------
  function pointCost(scores) { let n = 0; for (const k of KEYS) { if (!(scores[k] in POINT_COST)) return null; n += POINT_COST[scores[k]]; } return n; }
  function abilityIssues(build) {
    const s = build.baseAbilities, method = build.abilityMethod || "manual";
    if (method === "standard" && KEYS.map(k => s[k]).sort((a, b) => b - a).join() !== STANDARD.join()) return ["Use each of 15, 14, 13, 12, 10 and 8 once."];
    if (method === "point-buy") { const c = pointCost(s); if (c === null) return ["Point buy scores run from 8 to 15."]; if (c > POINTS) return ["That costs " + c + " points; you have " + POINTS + "."]; }
    return [];
  }
  function abilityRows(build, derived) {
    return KEYS.map(k => ({ key: k, name: ABIL_NAME[k], base: build.baseAbilities[k], bonus: derived.abilities[k].permanent - build.baseAbilities[k], score: derived.abilities[k].score, mod: derived.abilities[k].mod }));
  }
  function setAbilityMethod(build, method) {
    const b = clone(build); b.abilityMethod = method;
    if (method === "standard" && abilityIssues(b).length) b.baseAbilities = suggestAbilities(b.advancement[0].classId);
    if (method === "point-buy" && pointCost(b.baseAbilities) === null) b.baseAbilities = Object.fromEntries(KEYS.map(k => [k, Math.max(8, Math.min(15, b.baseAbilities[k]))]));
    if (method === "point-buy" && pointCost(b.baseAbilities) > POINTS) b.baseAbilities = Object.fromEntries(KEYS.map(k => [k, 8]));
    return b;
  }
  // Standard array: giving an ability a score swaps it with the ability that had that score, so each is still used once.
  function setAbility(build, key, value) {
    const b = clone(build), v = Math.round(Number(value)), method = b.abilityMethod || "manual";
    if (!KEYS.includes(key) || !Number.isFinite(v)) return b;
    if (method === "standard") {
      const other = KEYS.find(k => k !== key && b.baseAbilities[k] === v);
      if (!STANDARD.includes(v)) return b;
      if (other) b.baseAbilities[other] = b.baseAbilities[key];
      b.baseAbilities[key] = v;
    } else if (method === "point-buy") {
      const next = { ...b.baseAbilities, [key]: Math.max(8, Math.min(15, v)) };
      if (pointCost(next) <= POINTS) b.baseAbilities = next;
    } else b.baseAbilities[key] = Math.max(1, Math.min(20, v));
    return b;
  }

  // ---------- ability score improvements, feats, hit points ----------
  function improvementSlots(build) {
    const counts = {}, out = [];
    build.advancement.forEach((e, index) => {
      const classLevel = counts[e.classId] = (counts[e.classId] || 0) + 1;
      if (E().classes.getClass(e.classId).asiLevels.includes(classLevel)) out.push({ index, classId: e.classId, className: className(e.classId), classLevel, characterLevel: index + 1, asi: e.asi || null, feat: e.feat == null ? null : e.feat,
        done: e.feat != null || Object.values(obj(e.asi)).reduce((n, x) => n + x, 0) === 2 });
    });
    return out;
  }
  // choice: { asi: { str: 1, dex: 1 } } or { asi: { str: 2 } }, { feat: "id" }, or null to clear
  function setImprovement(build, index, choice) {
    const b = clone(build), e = b.advancement[index];
    if (!e) return b;
    delete e.asi; delete e.feat;
    if (choice && choice.feat) e.feat = String(choice.feat);
    else if (choice && choice.asi) {
      const asi = {};
      for (const k of KEYS) if (Number.isInteger(choice.asi[k]) && choice.asi[k] > 0) asi[k] = Math.min(2, choice.asi[k]);
      const sum = Object.values(asi).reduce((n, x) => n + x, 0); // one point so far is kept: the second is still to choose
      if (sum === 1 || sum === 2) e.asi = asi;
    }
    return b;
  }
  function featOptions(ctx) {
    return arr(obj(ctx.catalogs).feats).map(f => ({ id: f.id, name: f.name, source: /^hb-/.test(f.id) ? "homebrew" : /:/.test(f.id) ? "custom" : "srd", by: f.by,
      hint: [f.prerequisite ? "needs " + f.prerequisite : "", ...arr(f.benefits).slice(0, 2), f.abilityBonus ? Object.entries(f.abilityBonus).map(([k, n]) => signed(n) + " " + ABIL_NAME[k]).join(", ") : "", manualHint(f)].filter(Boolean).join(" · ") }));
  }
  function hpRows(build, derived) {
    const counts = {};
    return build.advancement.map((e, index) => {
      const c = E().classes.getClass(e.classId), classLevel = counts[e.classId] = (counts[e.classId] || 0) + 1;
      return { index, classId: e.classId, name: c.name, classLevel, die: c.hitDie, average: c.averageHp, roll: index === 0 ? c.hitDie : e.hpRoll == null ? null : e.hpRoll, fixed: index === 0, con: derived.abilities.con.mod };
    });
  }
  function setHpRoll(build, index, value) {
    const b = clone(build), e = b.advancement[index];
    if (!e || index === 0) return b;
    const n = Math.round(Number(value));
    if (value === null || value === "" || !Number.isFinite(n)) delete e.hpRoll; else e.hpRoll = Math.max(1, Math.min(E().classes.getClass(e.classId).hitDie, n));
    return b;
  }

  // ---------- manual overrides ----------
  function setOverride(build, field, value) {
    const b = clone(build), n = Number(value);
    b.overrides = obj(b.overrides);
    if (value === null || value === "" || !Number.isFinite(n)) delete b.overrides[field]; else b.overrides[field] = Math.round(n);
    if (!Object.keys(b.overrides).length) delete b.overrides;
    return b;
  }

  // ---------- rebuilding a hand-filled sheet ----------
  // What was typed on the old sheet and would be replaced, as text for its Notes: class, race, attack rows, features, spells
  // and inventory, after the notes already there. { notes, cut }: cut is true when it does not all fit in `limit` characters.
  // Then the notes already there are kept whole, as much of the copy as fits follows, and the text ends with "(cut: too long)".
  const CUT_MARK = "\n(cut: too long)";
  function rebuildNotes(old, limit = 6000) {
    const o = obj(old), text = v => String(v == null ? "" : v).trim(), before = text(o.notes) ? String(o.notes) : "";
    const attacks = arr(o.attacks).map(obj).filter(a => text(a.name) || text(a.dmg)).map(a => [text(a.name) || "Attack",
      a.save && a.save.dc ? "DC " + text(a.save.dc) + " " + text(a.save.abil).toUpperCase() + " save" : signed(Number(a.hit)) + " to hit", text(a.dmg)].filter(Boolean).join(", ")).join("; ");
    const kept = [["Class", o.cls], ["Race", o.race], ["Attacks", attacks], ["Features", o.features], ["Spells", o.spells], ["Inventory", o.inventory]].filter(x => text(x[1])).map(x => x[0] + ": " + x[1]).join("\n");
    if (!kept) return { notes: before, cut: false };
    const full = (before ? before + "\n\n" : "") + "From the sheet before the guided rebuild:\n" + kept;
    if (full.length <= limit) return { notes: full, cut: false };
    const room = limit - CUT_MARK.length;
    return { notes: before.length > room ? before.slice(0, limit) : full.slice(0, room) + CUT_MARK, cut: true };
  }

  // ---------- the step list ----------
  // Driven by what the derived sheet still reports as pending: every pending choice is counted under exactly one step.
  function steps(build, derived, ctx, extra) {
    const x = obj(extra), todo = Object.fromEntries(STEPS.map(([id]) => [id, 0])), gs = groups(build, derived, ctx);
    for (const g of gs) todo[g.step] += g.missing;
    const slots = improvementSlots(build);
    todo.abilities = abilityIssues(build).length ? 1 : 0;
    todo.improvements = slots.filter(s => !s.done).length;
    todo.spells = x.spells || 0;
    const warnings = Object.fromEntries(STEPS.map(([id]) => [id, []]));
    for (const w of derived.warnings) warnings[(WARNING_STEP.find(([re]) => re.test(w.code)) || [0, "review"])[1]].push(w.message);
    const show = { options: gs.some(g => g.step === "options"), improvements: slots.length > 0, hp: build.advancement.length > 1, spells: !!x.showSpells };
    const list = STEPS.map(([id, label]) => ({ id, label, todo: todo[id], warnings: warnings[id], show: show[id] !== false }));
    list.find(s => s.id === "review").todo = list.reduce((n, s) => n + (s.show && s.id !== "review" ? s.todo : 0), 0);
    return list;
  }

  // ---------- a hero saved before every step was done ----------
  // What the hero still needs, in plain words: the steps with something left to choose, and a weapon when it carries none.
  // helpers: { spells: builder-spells.js, equipment: builder-equipment.js, starter: the engine's ready set of spells }.
  // armed: an attack that rolls dice (a weapon, a damage cantrip, a monk's own hands), not the bare unarmed strike
  const armed = derived => arr(derived.attacks).some(a => a && /\dd\d/.test(String(a.damage || "")));
  function unfinished(build, derived, ctx, helpers) {
    const h = obj(helpers), sp = h.spells ? h.spells.status(build, derived, ctx) : { todo: 0, show: false };
    const list = steps(build, derived, ctx, { spells: sp.todo, showSpells: sp.show }).filter(s => s.show && s.id !== "review" && s.todo > 0).map(s => s.label);
    if (!armed(derived) && !list.includes("Equipment")) list.push("A weapon");
    return list;
  }
  // "Finish for me": every open choice takes its first free option, unset scores the class's suggested ones, an open ability
  // improvement +2 to the hero's best score below 19, a hero with no weapon its class's starting equipment, and open spell
  // picks the starter set. What the player chose is kept.
  function finishBuild(build, context, helpers) {
    const ctx = context || emptyContext(), h = obj(helpers);
    let b = clone(build);
    const D = x => { const r = derive(x, ctx.catalogs); return r.error ? null : r.derived; }, keep = next => { if (next && D(next)) b = next; };
    if (abilityIssues(b).length) keep({ ...clone(b), abilityMethod: "standard", baseAbilities: suggestAbilities(b.advancement[0].classId, b) });
    const stuck = new Set();
    for (let i = 0; i < 80; i++) {
      const d = D(b); if (!d) break;
      const g = groups(b, d, ctx).find(x => x.missing > 0 && !stuck.has(x.key) && x.options.some(o => !o.disabled && !x.chosen.includes(o.id)));
      if (!g) break;
      const o = g.options.find(o => !o.disabled && !g.chosen.includes(o.id)), before = JSON.stringify(b);
      try { keep(toggle(b, g, o.id, true, ctx)); } catch { /* a choice this cannot set is left for the player */ }
      if (JSON.stringify(b) === before) stuck.add(g.key);
    }
    for (const s of improvementSlots(b)) {
      if (s.done) continue;
      const d = D(b), score = k => Number(obj(obj(d && d.abilities)[k]).score) || Number(b.baseAbilities[k]) || 10;
      const best = [...KEYS].sort((x, y) => score(y) - score(x)).find(k => score(k) <= 18) || KEYS.find(k => score(k) <= 18);
      if (best) keep(setImprovement(b, s.index, { asi: { [best]: 2 } }));
    }
    let d = D(b);
    if (d && h.equipment && !armed(d)) { try { keep(h.equipment.applyStarting(b, b.advancement[0].classId, [], ctx)); } catch { /* no kit for this class */ } d = D(b); }
    if (d && h.spells && h.starter && h.spells.status(b, d, ctx).todo > 0) {
      const sheet = { classes: d.classes.map(c => ({ classId: c.id, level: c.level })), level: b.advancement.length, abil: Object.fromEntries(KEYS.map(k => [k, Number(obj(d.abilities[k]).score) || 10])), growth: { subclasses: obj(b.subclasses) } };
      try { const next = clone(b); next.spells = h.starter(sheet, ctx.catalogs, arr(b.spells).map(e => (typeof e === "string" ? { id: e } : e))); keep(next); } catch { /* the spells stay open */ }
    }
    // what the starter set left open (more spells to have ready than it names): the first spells of the class's list
    for (let i = 0; i < 60 && h.spells; i++) {
      const d2 = D(b); if (!d2 || !(h.spells.status(b, d2, ctx).todo > 0)) break;
      const v = h.spells.casting(b, d2, ctx).find(v => v.cantrips.have < v.cantrips.max || v.spells.have < (v.spells.max || 0) || (v.book && v.book.have < v.book.min)); if (!v) break;
      const wantCantrip = v.cantrips.have < v.cantrips.max, s = v.list.find(s => (wantCantrip ? s.level === 0 : s.level > 0) && !(s.chosen && s.prepared) && !s.offList); if (!s) break;
      const before = JSON.stringify(b.spells || []); let out = null;
      try { out = h.spells.toggleSpell(b, d2, ctx, v.classId, s.id, {}); } catch { break; }
      if (out && out.build) keep(out.build);
      if (JSON.stringify(b.spells || []) === before) break;
    }
    return b;
  }

  // ---------- "Add your own": the small forms, and the rules-catalog entry a filled form becomes ----------
  // [key, label, type, extra]: text, area, number, select (extra: options), check, list (comma separated), lines.
  const DAMAGE = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
  const bonusFields = keys => keys.map(([k, label]) => [k, label, "number", { min: -10, max: 10 }]);
  const abilityFields = (lo, hi) => KEYS.map(k => ["abilityBonus." + k, ABIL_NAME[k] + " bonus", "number", { min: lo, max: hi }]);
  const FORMS = {
    race: [["name", "Name", "text"], ["text", "What makes them special", "area"], ["size", "Size", "select", ["medium", "small", "large"]], ["speed", "Walking speed (feet)", "number", { min: 0, max: 120, value: 30 }],
      ["darkvision", "Sees in the dark (feet, 0 for none)", "number", { min: 0, max: 300, value: 0 }], ...abilityFields(-4, 4), ["languages", "Languages (separate with commas)", "list", { value: "Common" }],
      ["skills", "Skills they are trained in (commas)", "list"], ["traits", "Trait names (commas)", "list"]],
    class: [["name", "Subclass name", "text"], ["text", "What it is about", "area"], ["featuresByLevel", "Features, one per line, as: level: name", "lines", { placeholder: "3: Shadow Step\n6: Night Eyes" }]],
    background: [["name", "Name", "text"], ["text", "Story", "area"], ["skills.0", "First skill", "select", "skills"], ["skills.1", "Second skill", "select", "skills"],
      ["languageChoices", "Extra languages to choose (the rest of the two are tools)", "select", ["2", "1", "0"]], ["feature", "Feature name", "text"]],
    feat: [["name", "Name", "text"], ["text", "What it does", "area"], ["prerequisite", "Needs (optional)", "text"], ...abilityFields(0, 2),
      ...bonusFields([["acBonus", "Armor Class bonus"], ["saveBonus", "Bonus to all saving throws"], ["initiativeBonus", "Initiative bonus"]]), ["speedBonus", "Speed bonus (feet)", "number", { min: -60, max: 60 }],
      ["hpPerLevel", "Extra hit points per level", "number", { min: 0, max: 5 }]],
    spell: [["name", "Name", "text"], ["level", "Level (0 is a cantrip)", "select", ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]],
      ["school", "School", "select", ["", "abjuration", "conjuration", "divination", "enchantment", "evocation", "illusion", "necromancy", "transmutation"]], ["castingTime", "Casting time", "text", { value: "1 action" }],
      ["range", "Range", "text"], ["duration", "Duration", "text", { value: "Instantaneous" }], ["components", "Components (V, S, M)", "list", { value: "V, S" }], ["ritual", "Can be cast as a ritual", "check"],
      ["concentration", "Needs concentration", "check"], ["text", "What it does", "area"], ["damage", "Damage dice, for a cantrip that attacks (like 1d8)", "text"], ["damageType", "Damage type", "select", ["", ...DAMAGE]],
      ["attack", "It hits with", "select", [["", "no attack roll"], ["ranged", "a ranged spell attack"], ["melee", "a melee spell attack"]]], ["save", "Or the target saves with", "select", [["", "no saving throw"], ...ABILS]]],
    weapon: [["name", "Name", "text"], ["category", "Kind", "select", ["simple", "martial"]], ["weaponKind", "Used", "select", [["melee", "in melee"], ["ranged", "at range"]]], ["damage", "Damage dice (like 1d8)", "text", { value: "1d6" }],
      ["damageType", "Damage type", "select", ["slashing", "piercing", "bludgeoning", ...DAMAGE.filter(d => !/^(slashing|piercing|bludgeoning)$/.test(d))]], ["properties", "Properties (commas: finesse, light, heavy, two-handed, thrown, reach)", "list"], ["versatile", "Two-handed damage dice (if versatile)", "text"],
      ...bonusFields([["attackBonus", "Magic bonus to hit"], ["damageBonus", "Magic bonus to damage"]]), ["text", "Description", "area"]],
    armor: [["name", "Name", "text"], ["category", "Kind", "select", ["light", "medium", "heavy", "shield"]], ["baseAc", "Armor Class it gives (a shield: 2)", "number", { min: 0, max: 30, value: 11 }],
      ["dex", "Dexterity added", "select", [["full", "all of it"], ["max2", "at most +2"], ["none", "none"]]], ["strength", "Strength needed (0 for none)", "number", { min: 0, max: 30 }],
      ["stealthDisadvantage", "Makes sneaking harder", "check"], ...bonusFields([["acBonus", "Magic bonus to Armor Class"]]), ["text", "Description", "area"]],
    item: [["name", "Name", "text"], ["text", "Description", "area"], ["tool", "It is a tool you can be trained in", "check"], ["weight", "Weight (pounds)", "number", { min: 0, max: 100000 }]],
    "magic-item": [["name", "Name", "text"], ["text", "What it does", "area"], ["rarity", "Rarity", "list", { value: "uncommon" }], ["attunement", "Needs attunement", "check"],
      ...bonusFields([["acBonus", "Armor Class bonus"], ["saveBonus", "Bonus to all saving throws"], ["attackBonus", "Bonus to hit with every weapon"], ["damageBonus", "Bonus to damage with every weapon"],
        ["spellAttackBonus", "Bonus to spell attacks"], ["spellDcBonus", "Bonus to spell save DC"]])],
    ability: [["name", "Name", "text"], ["text", "What it does", "area"]],
  };
  function formFields(kind) {
    return (FORMS[kind] || []).map(([key, label, type, extra]) => ({ key, label, type, ...(type === "select" ? { options: (extra === "skills" ? Object.keys(E().derive.SKILLS) : extra).map(o => (Array.isArray(o) ? o : [o, o])) } : obj(extra)) }));
  }
  // values: { fieldKey: what was typed }. preset: fields the form does not ask for (a subclass's class, a spell's classes).
  function customEntry(kind, values, preset) {
    const entry = { kind, ...clone(obj(preset)) };
    for (const f of formFields(kind)) {
      let v = values[f.key];
      if (f.type === "check") v = v === true || v === "on" ? true : undefined;
      else if (v == null || String(v).trim() === "") v = undefined;
      else if (f.type === "number") { v = Number(v); if (!Number.isFinite(v) || (v === 0 && !/^(baseAc|speed)$/.test(f.key))) v = undefined; }
      else if (f.type === "list") v = String(v).split(",").map(x => x.trim()).filter(Boolean);
      else if (f.type === "lines") v = String(v).split("\n").map(line => /^\s*(\d{1,2})\s*[:.)-]\s*(.+)$/.exec(line)).filter(Boolean).map(m => ({ level: Number(m[1]), name: m[2].trim() }));
      else v = String(v).trim();
      if (v === undefined || (Array.isArray(v) && !v.length)) continue;
      const path = f.key.split(".");
      if (path.length === 1) entry[f.key] = v;
      else if (/^\d+$/.test(path[1])) (entry[path[0]] = entry[path[0]] || [])[Number(path[1])] = v;
      else (entry[path[0]] = entry[path[0]] || {})[path[1]] = v;
    }
    if (kind === "spell") entry.level = Number(entry.level) || 0;
    if (kind === "background") { entry.languageChoices = Number(entry.languageChoices ?? 2); entry.toolChoices = 2 - entry.languageChoices; entry.skills = uniq(arr(entry.skills).filter(Boolean)); }
    return entry;
  }

  // ---------- drawing a group (a string of HTML: every name and hint is escaped) ----------
  const CUSTOM = "__custom__";
  function groupHtml(g) {
    const pick = g.options.find(o => g.chosen.includes(o.id)), counter = g.count == null ? "" : g.count === 1 ? "" : `<span class="bd-count${g.missing ? " todo" : ""}">${esc(g.chosen.length)} of ${esc(g.count)} chosen</span>`;
    const src = o => (o.source && o.source !== "srd" ? " (" + (o.source === "campaign" ? "campaign" : o.source === "homebrew" ? o.by || "homebrew" : "your table") + ")" : "");
    let body;
    if (g.count === 1) {
      body = `<select data-group="${esc(g.key)}" class="bd-select">${pick ? "" : `<option value="">Choose...</option>`}` +
        g.options.map(o => `<option value="${esc(o.id)}"${g.chosen.includes(o.id) ? " selected" : ""}${o.disabled ? " disabled" : ""}>${esc(o.name + src(o))}${o.disabled && o.why ? " (" + esc(o.why) + ")" : ""}</option>`).join("") +
        (g.custom ? `<option value="${CUSTOM}">Add your own...</option>` : "") + `</select>` +
        (pick && pick.hint ? `<p class="bd-gives"><b>${esc(pick.name)} gives:</b> ${esc(pick.hint)}</p>` : g.missing ? `<p class="bd-gives todo">Not chosen yet.</p>` : "");
    } else {
      const full = g.count != null && g.chosen.length >= g.count;
      body = `<div class="bd-checks">` + g.options.map(o => { const on = g.chosen.includes(o.id), off = !on && (o.disabled || full);
        return `<label class="bd-check${on ? " on" : ""}${off ? " off" : ""}"><input type="checkbox" data-group="${esc(g.key)}" value="${esc(o.id)}"${on ? " checked" : ""}${off ? " disabled" : ""}><span><b>${esc(o.name + src(o))}</b>${
          o.disabled && !on && o.why ? `<small>${esc(o.why)}</small>` : o.hint ? `<small>${esc(o.hint)}</small>` : ""}</span></label>`; }).join("") + `</div>` +
        (g.custom ? `<button type="button" class="mini" data-custom="${esc(g.custom)}" data-for="${esc(g.key)}">Add your own...</button>` : "");
    }
    return `<div class="bd-group" data-key="${esc(g.key)}"><h4>${esc(g.label)} ${counter}</h4>${g.help ? `<p class="hint">${esc(g.help)}</p>` : ""}${body}</div>`;
  }

  // ----- saving -----
  // The whole sheet the builder sends when it saves. opened is the copy made when the builder was opened, live the sheet as
  // it is now (null for a new one), play the play state and revision this screen last received. The builder owns the build; everything else comes from the live sheet, so a note, a
  // picture or a name somebody changed while the builder was open is not put back to what it was. The name typed in the
  // builder counts when it was changed there. On a rebuild the hand-filled text is copied into Notes, from the live sheet.
  function saveSheet({ opened, live, play, typed, fallback, build, isNew, rebuild }) {
    const base = live || opened, copy = v => JSON.parse(JSON.stringify(v));
    const name = (typed && typed !== opened.name ? typed : base.name || typed) || fallback;
    const sheet = { ...copy(base), ...play, name, build, ...(isNew || !base.build || base.hp >= base.hpMax ? { hp: 999 } : {}) };
    if (rebuild) { // keep what was typed on the hand-filled sheet
      const moved = rebuildNotes(base); // attack rows included; cut with a marker when it does not all fit
      if (moved.notes) sheet.notes = moved.notes;
      delete sheet.classes;
    }
    return sheet;
  }

  const api = { unfinished: scoped(unfinished), finishBuild: scoped(finishBuild), saveSheet, within, scoped, ABILS, KEYS, STANDARD, POINTS, POINT_COST, STEPS, CUSTOM, LANGUAGES: LANGUAGES(), newBuild, suggestAbilities, derive, refOf, localId, withManual, title, className, esc, mod, signed,
    raceOptions, raceHint, raceCustomFrom, classOptions: scoped(classOptions), classRows: scoped(classRows), classHint, multiclassNeeds, addLevel: scoped(addLevel), removeLevel, changeClass: scoped(changeClass), subclassOptions: scoped(subclassOptions), subclassDef, backgroundOptions, backgroundDef,
    groups: scoped(groups), setChoice: scoped(setChoice), toggle: scoped(toggle), pointCost, abilityIssues, abilityRows, setAbilityMethod, setAbility, improvementSlots: scoped(improvementSlots), setImprovement, featOptions, hpRows: scoped(hpRows), setHpRoll: scoped(setHpRoll), setOverride,
    rebuildNotes, steps: scoped(steps), formFields, customEntry, groupHtml };
  if (node) module.exports = api; else root.BuilderCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
