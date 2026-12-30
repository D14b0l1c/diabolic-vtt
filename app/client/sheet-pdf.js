// Diabolic VTT - a hero from a character sheet PDF (docs/sheet-pdf.md): the fillable 5e sheet, or a sheet exported from another tool,
// which has many boxes of the same names. pdf-form.js reads what was typed into the form; this file puts each box into the box
// of the same name on the app's own sheet, which has the same layout. The result is a
// hand-filled hero: its numbers are the ones on the paper. The spells and weapons it names are found in the game's own lists
// (sheet-match.js), so that they can be used and not only read. What is empty, or cannot be read for certain, is a spot for the
// player to fill in or skip (gaps, drawn by import-gaps.js); every stand-in is said. What does not fit a box goes to the hero's notes.
// Pure: no page, no network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./pdf-form.js"), require("./sheet-match.js"));
  else root.SheetPdf = factory(root.PdfForm, root.SheetMatch);
})(typeof globalThis === "object" ? globalThis : this, function (PdfForm, Match) {
  const ABILS = ["str", "dex", "con", "int", "wis", "cha"], NAMES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  // the skills in the order of the sheet: the app's name, its ability, its box; the circles beside them are "Check Box 23" to 40
  const SKILLS = [["Acrobatics", "dex"], ["Animal Handling", "wis", "animal"], ["Arcana", "int"], ["Athletics", "str"], ["Deception", "cha"], ["History", "int"], ["Insight", "wis"], ["Intimidation", "cha"], ["Investigation", "int"],
    ["Medicine", "wis"], ["Nature", "int"], ["Perception", "wis"], ["Performance", "cha"], ["Persuasion", "cha"], ["Religion", "int"], ["Sleight of Hand", "dex"], ["Stealth", "dex"], ["Survival", "wis"]];
  const SAVE_DOT = { str: 11, dex: 18, con: 19, int: 20, wis: 21, cha: 22 };
  const CLASSES = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];
  // the first "Spells 10.." box of each level, cantrips first; a level's slots are "SlotsTotal 19" (level 1) to 27
  const SPELL_FROM = [14, 23, 34, 47, 60, 73, 82, 91, 100, 107], CANTRIPS = [14, 16, 17, 18, 19, 20, 21, 22], LAST_SPELL = 113;
  const spellBox = n => "Spells 10" + (n < 100 ? n : "10" + (n - 100)); // the form names box 110 "Spells 101010"
  const key = name => String(name).toLowerCase().replace(/[^a-z0-9]/g, "");
  const sign = n => (n >= 0 ? "+" : "") + n;
  const number = t => { const m = /[+\u2212\u2013-]?\s*\d+/.exec(String(t ?? "").replace(/(\d)[,\u00a0 ](?=\d{3}\b)/g, "$1")); return m ? Number(m[0].replace(/\s/g, "").replace(/[\u2212\u2013]/, "-")) : null; };
  const within = (n, lo, hi) => (n !== null && n >= lo && n <= hi ? n : null);
  const modOf = score => Math.floor((score - 10) / 2);

  // Which form is this, by the names of its boxes? "sheet", "exported" (a sheet written by another tool) or "".
  const FORMS = { sheet: ["charactername", "classlevel", "hpmax", "strmod", "wpnname", "checkbox23"], exported: ["charactername", "classlevel", "maxhp", "strmod", "wpnname", "strprof", "featurestraits1", "eqname0"] };
  const known = fields => { const has = new Set(Object.keys(fields).map(key)); return Object.keys(FORMS).find(f => FORMS[f].every(k => has.has(k))) || ""; };
  const MARK = { p: 1, "\u2022": 1, e: 2 }; // beside a save or skill on an exported sheet; "H" is half the bonus, which has no dot here
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  // People write the score in the large box and the modifier in the small one, or the other way round.
  function score(big, small) {
    const a = number(big), b = number(small), bare = t => !/[+\u2212\u2013-]/.test(String(t || ""));
    const ok = (s, m, text) => within(s, 1, 30) !== null && bare(text) && (m === null || modOf(s) === m);
    if (ok(a, b, big) && (b !== null || a > 5)) return { score: a };
    if (ok(b, a, small) && (a !== null || b > 5)) return { score: b };
    // they disagree, or only a modifier is there: the likelier score, and the player is told
    const s = [[a, big], [b, small]].filter(([n, t]) => within(n, 6, 30) !== null && bare(t)).map(x => x[0]).sort((x, y) => y - x)[0];
    if (s !== undefined) return { score: s, unsure: true };
    const m = within(a ?? b, -5, 10); return m === null ? { score: 10, empty: true } : { score: 10 + 2 * m, unsure: true };
  }
  // "Rogue (Thief) 3 / Wizard 2" -> the classes with their levels, or null when it cannot be read that way
  function classesOf(text) {
    const parts = String(text || "").split(/[\/,;&+]|\band\b/i).map(p => p.trim()).filter(Boolean), rows = [];
    for (const p of parts) {
      const words = p.toLowerCase().match(/[a-z]+/g) || [], id = CLASSES.find(c => words.includes(c)), level = within(number(p), 1, 20);
      if (!id || level === null || rows.some(r => r.classId === id)) return null;
      rows.push({ classId: id, level });
    }
    return rows.length && rows.reduce((n, r) => n + r.level, 0) <= 20 ? rows : null;
  }

  const LONGEST = { traits: 600, ideals: 600, bonds: 600, flaws: 600, profs: 1500, backstory: 6000, allies: 3000, treasure: 3000 }; // sheet-sync.js STORY
  const BOX = { features2: "more features", inventory: "equipment", traits: "personality", profs: "proficiencies and languages" };
  // text in two parts, cut at the end of a line where there is one
  const halves = (t, max) => { if (t.length <= max) return [t, ""]; const at = t.lastIndexOf("\n", max), cut = at > max / 2 ? at : max; return [t.slice(0, cut).trim(), t.slice(cut).trim()]; };
  const spellLine = (level, slots, names) => (names.length || slots ? `${level === null ? "Spells" : level ? "Level " + level : "Cantrips"}${slots ? ` (${slots} slot${slots === 1 ? "" : "s"})` : ""}: ${names.join(", ")}`.trim() : "");
  // The exported sheet's spells: one list down the pages, with a heading before each level ("=== 1st LEVEL ===", "4 Slots OOOO"), and beside
  // each spell whether it is prepared ("P", else "O"), what gives it, its saving throw, time, range and duration
  function listed(fields, text) {
    const rows = []; let row = null;
    for (const [name, v] of Object.entries(fields)) {
      if (typeof v !== "string" || !v) continue;
      const n = /^spellName(\d+)$/i.exec(name);
      if (/^spellHeader\d+$/i.test(name)) rows.push(row = { level: /cantrip/i.test(v) ? 0 : within(number(v), 1, 9), slots: null, spells: [] });
      else if (/^spellSlotHeader\d+$/i.test(name) && row) row.slots = /slot/i.test(v) ? number(v) : null;
      else if (n) {
        if (!row) rows.push(row = { level: null, slots: null, spells: [] });
        const at = k => text(k + n[1]), save = /^(str|dex|con|int|wis|cha)\b/i.exec(at("spellSaveHit"));
        row.spells.push({ name: v.trim(), mark: at("spellPrepared") || "O", source: at("spellSource"), time: at("spellCastingTime"), range: at("spellRange"), duration: at("spellDuration"), ...(save ? { save: save[1].toLowerCase() } : {}) });
      }
    }
    return rows;
  }

  const NOTHING = "it stays empty"; // what is used for a spot the hero can do without
  // What a box is asked to hold: the answer read as the sheet keeps it, or undefined when it is not one.
  const READ = {
    words: max => t => (t.length <= max ? t : undefined),
    whole: (lo, hi) => t => (/^[+\u2212\u2013-]?\d+$/.test(t) ? within(number(t), lo, hi) ?? undefined : undefined),
    damage: t => (t.length <= 40 && /^\d/.test(t) ? t : undefined),
    classes: t => classesOf(t) || undefined,
  };

  // fields: what PdfForm.read answered. answers: { path: text } what the player wrote for the spots asked about; "" is skipped.
  // catalogs: the game's lists (build-sheet.js catalogsFor); engine: DiabolicEngine. Without them spells and weapons stay text.
  // Answers { sheet, notes: [words for the player], gaps, skipped: [what is used instead, in words] }. A gap: { path, label, help, box:
  // "text" | "long" | "number" | "choice", options, value, skip, why (an answer that cannot be used), optional (it may well stay empty) }.
  function hero(fields, { answers = {}, catalogs = null, engine = null } = {}) {
    const gaps = [], skipped = [];
    // undefined: not answered yet, skipped, or not to be read; the caller then uses the stand-in that `used` names
    const ask = (path, label, { read, bad, used, help = "", box = "text", options, value = "", optional = false }) => {
      const said = Object.hasOwn(answers, path) ? String(answers[path] ?? "").trim() : null, got = said ? read(said) : undefined;
      if (got !== undefined) return got;
      if (said === "") { if (used !== NOTHING) skipped.push(`${label}: ${used}.`); return undefined; }
      gaps.push({ path, label, help, box, ...(options ? { options } : {}), value: said ?? String(value), skip: used, ...(said ? { why: bad } : optional ? { optional } : {}) });
      return undefined;
    };
    const box = new Map(Object.entries(fields).map(([k, v]) => [key(k), v]));
    const exported = known(fields) === "exported";
    const text = k => { const v = box.get(key(k)); return typeof v === "string" ? v.trim() : ""; }, tick = n => { const v = box.get("checkbox" + n); return v === true || (typeof v === "string" && v !== "" && v !== "Off"); };
    const sheet = { name: text("CharacterName") || text("CharacterName 2") }, notes = [], more = [];
    if (!sheet.name) sheet.name = ask("/name", "Name", { read: READ.words(40), bad: "Use at most 40 letters.", used: 'the hero is called "New hero"' }) || "New hero";
    const cls = text("ClassLevel"), rows = classesOf(cls) || ask("/cls", "Class and level", { read: READ.classes, bad: "Write a class and its level, such as Rogue 3. With two classes: Fighter 2 / Wizard 3.",
      help: (cls ? `The sheet says "${cls.slice(0, 60)}". ` : "") + "For example: Rogue 3", used: cls ? "those words stay, and spells have no buttons" : "the hero is level 1 and has no class" });
    if (rows) {
      sheet.classes = rows; sheet.level = rows.reduce((n, r) => n + r.level, 0); sheet.cls = rows.map(r => r.classId[0].toUpperCase() + r.classId.slice(1) + " " + r.level).join(" / ");
      if (key(sheet.cls) !== key(cls)) more.push("Class & level on the sheet: " + cls);
    } else { sheet.cls = cls; sheet.level = within(number(cls), 1, 20) ?? 1; }
    sheet.race = text("Race") || ask("/race", "Race", { read: READ.words(40), bad: "Use at most 40 letters.", used: NOTHING, optional: true }) || "";

    sheet.abil = {}; const mods = {};
    for (const k of ABILS) {
      const r = score(text(k), text(k + "mod")), has = [text(k), text(k + "mod")].filter(Boolean).join(" and ");
      sheet.abil[k] = r.unsure || r.empty ? ask("/abil/" + k, NAMES[k], { box: "number", read: READ.whole(1, 30), bad: "Write a whole number from 1 to 30.", value: r.empty ? "" : r.score,
        help: r.empty ? "The score, such as 14, not the bonus." : `The sheet says ${has}. Is this the score?`, used: r.score + " is used" }) ?? r.score : r.score;
      mods[k] = modOf(sheet.abil[k]);
    }
    // trained: the circle is filled in, or the bonus written there is the one a trained hero has
    const prof = 2 + Math.floor((sheet.level - 1) / 4), other = [];
    const training = (dot, written, ability, most, name) => {
      const plain = modOf(sheet.abil[ability]), n = number(written), is = [0, 1, 2].slice(0, most + 1).find(x => n === plain + x * prof), got = exported ? Math.min(dot, most) : dot ? (is === 2 ? 2 : 1) : is || 0;
      if (n !== null && n !== plain + got * prof) other.push(`${name} ${sign(n)}`);
      return got;
    };
    const mark = k => MARK[text(k + "Prof").toLowerCase()] || 0;
    sheet.saves = {}; for (const k of ABILS) sheet.saves[k] = training(exported ? mark(k) : tick(SAVE_DOT[k]), text("ST " + NAMES[k]), k, 1, NAMES[k] + " save") > 0;
    sheet.skills = {}; SKILLS.forEach(([name, ability, own], i) => { const t = training(exported ? mark(name) : tick(23 + i), text(own || name), ability, 2, name); if (t) sheet.skills[name] = t; });
    if (other.length) { notes.push("These bonuses on the sheet differ from what the table works out: " + other.join(", ") + ". They are in the hero's notes."); more.push("Other bonuses on the sheet: " + other.join(", ")); }

    const all = (name, from, to) => range(from, to).map(n => text(name + n)).filter(Boolean);
    const thing = (name, qty, worn) => { const n = number(text(qty)); return text(name) && { name: text(name), line: text(name) + (n > 1 ? " x" + n : "") + worn }; };
    const things = exported ? [...range(1, 3).map(n => thing("Attuned Name" + n, "Attuned Qty" + n, " (attuned)")), ...range(0, 55).map(n => thing("Eq Name" + n, "Eq Qty" + n, ""))].filter(Boolean)
      : text("Equipment").split(/[\n;]|,(?!\s*(?:light|hand|heavy)\b)/).map(t => t.trim()).filter(Boolean).map(t => ({ name: t.replace(/^\d+\s*(?:x\s*)?(?=[a-z])|\s*(?:x\s*\d+|\(\s*\d+\s*\))$/gi, "").trim(), line: t }));
    const lists = catalogs || {}, defs = rows && engine ? rows.map(r => engine.classes.getClass(r.classId)) : [];
    const trained = def => defs.some(c => c.weapons.includes(def.category) || c.weapons.includes(def.id)), swing = (def, name) => Match.attack(def, name, { mods, prof, trained });

    const put = (k, box, lo, hi) => { const n = within(number(text(box)), lo, hi); if (n !== null) sheet[k] = n; return n !== null; };
    // what the table uses for an empty box (server.js cleanSheet) is what is said here
    const needed = (k, box, lo, hi, label, plain, value, help) => { const stand = value === "" ? plain : value; if (!put(k, box, lo, hi)) sheet[k] = ask("/" + k, label, { box: "number", read: READ.whole(lo, hi), bad: `Write a whole number from ${lo} to ${hi}.`, value, help: (text(box) ? `The sheet says "${text(box).slice(0, 40)}". ` : "") + help, used: stand + " is used" }) ?? stand; };
    const worn = Match.armorClass(lists.armor, things.map(t => t.name), mods.dex);
    needed("ac", "AC", 0, 40, "Armor Class", 10, worn ?? "", worn === null ? "For example: 15" : "Worked out from the armor on the sheet.");
    const con = mods.con, health = defs.length ? rows.reduce((n, r, i) => n + r.level * (defs[i].averageHp + con), 0) + defs[0].hitDie - defs[0].averageHp : null;
    needed("hpMax", exported ? "MaxHP" : "HPMax", 1, 999, "Hit points", 10, health === null ? "" : Math.max(rows.reduce((n, r) => n + r.level, 0), health), health === null ? "The highest number, when nobody hurt the hero." : "The average for this class and level.");
    needed("speed", "Speed", 0, 200, "Speed in feet", 30, "", "For example: 30"); put("xp", exported ? "EXPERIENCE POINTS" : "XP", 0, 1e6);
    const dice = exported ? text("Total") : text("HDTotal") || text("HD"); if (dice) sheet.hitDice = dice.slice(0, 40);

    // a row with no number in it, or more than fits the row, is kept in words
    sheet.attacks = [];
    for (const i of range(1, exported ? 6 : 3)) {
      const name = text("Wpn Name" + (i > 1 ? i : "")), hit = text(`Wpn${i} AtkBonus`), dmg = text(`Wpn${i} Damage`), said = text("Wpn Notes" + i); if (!name && !hit && !dmg) continue;
      const save = /\bdc\s*(\d{1,2})\s*(str|dex|con|int|wis|cha)|\b(str|dex|con|int|wis|cha)\w*\s*(?:save\s*)?(?:dc\s*)?(\d{1,2})\b/i.exec(hit);
      const at = "/attacks/" + sheet.attacks.length, label = (name || "Attack").slice(0, 40), known = swing(Match.thing(lists.weapons, name), label), isSpell = !!Match.find(lists.spells, name), written = within(number(hit), -10, 30);
      const bonus = save ? 0 : written ?? ask(at + "/hit", label + ": bonus to hit", { box: "number", read: READ.whole(-10, 30), bad: "Write a whole number, such as 5.", value: known ? known.hit : "", help: known ? "Worked out from the hero's numbers." : "For example: 5", used: `${sign(known ? known.hit : 0)} is used`, optional: !known }) ?? (known ? known.hit : 0);
      const harm = dmg || ask(at + "/dmg", label + ": damage", { read: READ.damage, bad: "Start with the dice, such as 1d8+3 slashing.", value: known ? known.dmg : "", help: known ? "Worked out from the hero's numbers." : "For example: 1d8+3 slashing", used: known ? known.dmg + " is used" : "no damage is rolled", optional: !known || isSpell }) || (known ? known.dmg : "");
      sheet.attacks.push({ name: label, hit: bonus, dmg: harm.slice(0, 40), ...(save ? { save: { dc: Number(save[1] || save[4]), abil: (save[2] || save[3]).toLowerCase() } } : {}) });
      if (name.length > 40 || dmg.length > 40 || said) more.push(`Attack: ${[name, hit, dmg, said].filter(Boolean).join(", ")}`);
    }
    // a weapon the hero carries and has no row for gets one, with the hero's own numbers
    const made = [];
    things.forEach((t, i) => {
      let def = Match.thing(lists.weapons, t.name);
      if (!def) { const like = Match.near(lists.weapons, t.name); if (like.length) def = Match.thing(lists.weapons, ask("/things/" + i, `"${t.name}"`, { box: "choice", options: like.map(x => x.name), read: v => (like.some(x => x.name === v) ? v : undefined), bad: "Choose one of the list.", help: "Is it one of these weapons?", used: "it stays in the equipment as it is written" }) || ""); }
      const row = def && swing(def, Match.thing(lists.weapons, t.name) ? t.name : def.name); if (!row || sheet.attacks.length >= 12 || sheet.attacks.some(a => { const have = Match.thing(lists.weapons, a.name); return a.name === row.name || (have && have.id === def.id); })) return;
      sheet.attacks.push(row); made.push(`${row.name} (${sign(row.hit)}, ${row.dmg})`);
    });
    if (made.length) notes.push("Attacks made for weapons in the equipment: " + made.join(", ") + ".");
    if (text("AttacksSpellcasting")) more.push("Attacks & spellcasting:\n" + text("AttacksSpellcasting"));

    for (const [k, b] of Object.entries({ background: "Background", alignment: "Alignment", traits: "PersonalityTraits", ideals: "Ideals", bonds: "Bonds", flaws: "Flaws", profs: "ProficienciesLang", age: "Age", height: "Height", weight: "Weight",
      eyes: "Eyes", skin: "Skin", hair: "Hair", backstory: "Backstory", features: "Features and Traits", features2: "Feat+Traits", treasure: "Treasure" })) if (text(b)) sheet[k] = text(b);
    if (exported) {
      // the features run on over six boxes: what one box of the app cannot hold goes on in the next
      const [first, rest] = halves(all("FeaturesTraits", 1, 6).join("\n"), 6000); if (first) sheet.features = first; if (rest) sheet.features2 = rest;
      for (const [label, words] of [["Defenses", text("Defenses")], ["Save modifiers", text("SaveModifiers")], ["Senses", text("AdditionalSenses")], ["Gender", text("GENDER")], ["Size", text("SIZE")], ["Faith", text("FAITH")]]) if (words) more.push(`${label}: ${words}`);
      for (const [label, words] of [["Appearance", text("Appearance")], ["", all("Actions", 1, 2).join("\n")], ["Additional notes", all("AdditionalNotes", 1, 2).join("\n")]]) if (words) more.push((label ? label + ":\n" : "") + words);
      for (const n of range(1, 3)) if (text("CustomSkill" + n)) more.push(`Skill: ${text("CustomSkill" + n)} ${text("Custom Skill Bonus" + n)}`);
    }
    const allies = [text("FactionName"), text(exported ? "AlliesOrganizations" : "Allies")].filter(Boolean).join("\n"); if (allies) sheet.allies = allies;
    const coins = ["PP", "GP", "EP", "SP", "CP"].filter(k => number(text(k))).map(k => `${text(k)} ${k.toLowerCase()}`).join(", ");
    const carried = exported ? things.map(t => t.line).join("\n") : text("Equipment");
    sheet.inventory = [carried || ask("/inventory", "Equipment", { box: "long", read: READ.words(5000), bad: "That is too long.", help: "One thing on each line.", used: NOTHING, optional: true }), coins && "Coins on the sheet: " + coins].filter(Boolean).join("\n");
    for (const [k, label, max] of [["background", "Background", 40], ["alignment", "Alignment", 40]]) if (!sheet[k]) { const v = ask("/" + k, label, { read: READ.words(max), bad: `Use at most ${max} letters.`, used: NOTHING, optional: true }); if (v) sheet[k] = v; }

    const ability = ABILS.find(k => key(text(exported ? "spellCastingAbility0" : "SpellcastingAbility 2")).startsWith(k)); if (ability) sheet.spellAbil = ability;
    const levels = exported ? listed(fields, text) : SPELL_FROM.map((from, level) => {
      const ids = level ? [...(level === 1 ? [15] : []), ...Array.from({ length: (SPELL_FROM[level + 1] || LAST_SPELL + 1) - from }, (_, i) => from + i)] : CANTRIPS;
      return { level, slots: level ? number(text("SlotsTotal " + (18 + level))) : null, spells: ids.map(n => ({ name: text(spellBox(n)) })).filter(x => x.name) };
    });
    // each spell is looked for in the game's list; one that only looks alike is asked about, and any other keeps its name
    if (catalogs) {
      const found = levels.flatMap(l => l.spells.map(x => ({ ...x, level: l.level })));
      found.forEach((x, i) => {
        x.def = Match.find(lists.spells, x.name); if (x.def || !rows) return;
        const like = Match.near(lists.spells, x.name);
        if (like.length) x.def = Match.find(lists.spells, ask("/spells/" + i, `The spell "${x.name}"`, { box: "choice", options: like.map(o => o.name), read: v => (like.some(o => o.name === v) ? v : undefined), bad: "Choose one of the list.", help: "Is it one of these?", used: "it keeps its name, and the table does not know what it does" }) || "");
        else if (x.level === null) x.level = ask(`/spells/${i}/level`, `The spell "${x.name}": its level`, { box: "number", read: READ.whole(0, 9), bad: "Write a whole number from 0 to 9.", help: "0 for a cantrip.", used: "it stays as text" }) ?? null;
      });
      const magic = rows && engine ? Match.spells(found, rows, engine.heroSpells.CASTERS) : { manual: [], unmarked: [] };
      if (magic.casting) sheet.casting = magic.casting;
      if (magic.growth) sheet.growth = magic.growth;
      if (magic.manual.length) notes.push("Not in this game's lists, so the button spends the slot and you say what happens: " + magic.manual.join(", ") + ".");
      if (magic.unmarked.length) notes.push(`The sheet does not mark which ${magic.unmarked.join(" and ")} spells are prepared. Choose them on the hero's sheet, under Spells.`);
      if (magic.casting) {
        const derived = engine.heroSpells.derivedOf(sheet, catalogs), has = {}; for (const t of derived ? engine.buildSheet.trackers(derived) : []) if (t.group === "slot" || t.group === "pact") has[t.level] = (has[t.level] || 0) + t.max;
        const differ = levels.filter(l => l.level && l.slots !== null && l.slots !== (has[l.level] || 0)).map(l => `level ${l.level}: ${l.slots} on the sheet, ${has[l.level] || 0} here`);
        if (differ.length) notes.push("The table counts spell slots by class and level, which differs from the sheet (" + differ.join("; ") + ").");
      }
    }
    const lines = levels.map(l => spellLine(l.level, l.slots, l.spells.map(x => x.name))).filter(Boolean);
    if (lines.length) { const n = exported ? 0 : 2, head = [text("SpellcastingClass" + n), text("SpellSaveDC" + n) && "save DC " + text("SpellSaveDC" + n), text("SpellAtkBonus" + n) && "attack " + text("SpellAtkBonus" + n)].filter(Boolean).join(", "); sheet.spells = [head, ...lines].filter(Boolean).join("\n"); }
    if (skipped.length) more.push("Skipped when the sheet was brought in, so a stand-in is used:\n" + skipped.join("\n"));
    if (more.length) sheet.notes = more.join("\n\n");
    const long = Object.entries({ features: 6000, features2: 6000, inventory: 6000, spells: 6000, notes: 6000, ...LONGEST }).filter(([k, max]) => String(sheet[k] || "").length > max).map(([k]) => k);
    if (long.length) notes.push("Longer than the table's sheet can hold, so the end is left out: " + long.map(k => BOX[k] || k).join(", ") + ".");
    notes.push("The hero comes in with the numbers on the sheet." + (catalogs ? "" : " Spells and equipment come as text."));
    return { sheet, notes, gaps, skipped };
  }

  const isPdf = async file => { const b = new Uint8Array(await file.slice(0, 1024).arrayBuffer()); return String.fromCharCode(...b).includes("%PDF-"); };
  // the identity of a hero: the same for the same boxes, so that the same PDF brought in twice is one hero
  function idOf(fields) {
    const s = JSON.stringify(Object.entries(fields).sort((a, b) => (a[0] < b[0] ? -1 : 1))); let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
    return "pdf-" + [a, b].map(n => (n >>> 0).toString(16).padStart(8, "0")).join("");
  }
  // A PDF as { fields, answers }: what is read once, and what the player adds to it. Throws with words for the person.
  async function open(data) {
    const { fields } = await PdfForm.read(data);
    if (!known(fields)) throw new PdfForm.PdfError("OTHER_FORM", "This PDF is a form, but not the fillable 5e character sheet or a sheet export that is known here, so its boxes are not known here.");
    if (!Object.values(fields).some(v => typeof v === "string" && v.trim())) throw new PdfForm.PdfError("EMPTY_FORM", "This character sheet is empty: nothing is typed in its boxes.");
    return { fields, answers: {} };
  }
  // The hero of it now: { sheet, notes, gaps, skipped }. env: { catalogs, engine }, see hero.
  const now = (raw, env = {}) => { const out = hero(raw.fields, { ...env, answers: raw.answers }); return { ...out, sheet: { id: idOf(raw.fields), ...out.sheet } }; };
  const read = async (data, env) => now(await open(data), env);
  const gaps = (raw, env) => now(raw, env).gaps;
  // answers: { path: text } for the spots shown; an empty one is skipped. Answers { raw, skipped }; what cannot be used is asked again.
  function fill(raw, answers, env) { const next = { fields: raw.fields, answers: { ...raw.answers, ...answers } }; return { raw: next, skipped: now(next, env).skipped }; }
  // The text of a hero file, with what the player should see: { text, notes, gaps, skipped, raw }. heroFile: the engine's.
  function heroFileOf(raw, heroFile, env) { const { sheet, ...rest } = now(raw, env); return { text: JSON.stringify(heroFile.write({ sheet, catalogs: {} })), ...rest, raw, numbers: { ac: sheet.ac, hpMax: sheet.hpMax, speed: sheet.speed } }; }
  // What the player pressed below the spots, as heroFileOf's answer: "save" what is in the boxes (said: { path: text }), "skip" all of
  // them, or "change" what was answered: then every spot is there again, with `before` to put in the boxes.
  function answer(chosen, what, said, heroFile, env) {
    const { raw, before = {} } = chosen, kept = raw.left || []; // left: worked-out values that stood in the boxes and were left as they were
    if (what === "change") return { ...heroFileOf({ ...raw, answers: {} }, heroFile, env), before: raw.answers, asking: true };
    // such a value follows the other answers: hit points go with the Constitution filled in beside them, or after them
    const had = Object.fromEntries(chosen.gaps.map(g => [g.path, before[g.path] ?? g.value])), given = what === "save" ? said : {};
    const same = p => given[p] !== "" && given[p] === had[p] && (kept.includes(p) || !Object.hasOwn(before, p));
    const left = [...new Set([...kept.filter(p => !Object.hasOwn(given, p)), ...Object.keys(given).filter(same)])], own = Object.fromEntries(Object.entries({ ...raw.answers, ...given }).filter(([p]) => !left.includes(p)));
    const then = Object.fromEntries(gaps({ fields: raw.fields, answers: own }, env).map(g => [g.path, g.value]));
    let next = { fields: raw.fields, answers: { ...own, ...Object.fromEntries(left.filter(p => then[p]).map(p => [p, then[p]])) }, left };
    // an answer can bring up another spot, so skipping goes on until none is left
    for (let i = 0; what === "skip" && i < 9; i++) { const open = gaps(next, env); if (!open.length) break; next = { ...fill(next, Object.fromEntries(open.map(g => [g.path, ""])), env).raw, left }; }
    return heroFileOf(next, heroFile, env);
  }
  // What the person chose, as the text of a hero file. A hero file is passed on as it is: { text, notes }.
  async function asHeroFile(file, heroFile, env) {
    if (!(await isPdf(file))) return { text: await file.text(), notes: [] };
    return heroFileOf(await open(await file.arrayBuffer()), heroFile, env);
  }
  return { open, read, hero, gaps, fill, isPdf, known, asHeroFile, heroFileOf, answer };
});
