// Diabolic VTT - a hero from the fillable 5e character sheet PDF (docs/sheet-pdf.md). pdf-form.js reads what was typed into the
// form; this file puts each box into the box of the same name on the app's own sheet, which has the same layout. The result is a
// hand-filled hero: its numbers are the ones on the paper, and nothing is looked up or guessed by name. What does not fit a box
// goes to the hero's notes, and what the player should look at is said in notes[].
// Pure: no page, no network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./pdf-form.js"));
  else root.SheetPdf = factory(root.PdfForm);
})(typeof globalThis === "object" ? globalThis : this, function (PdfForm) {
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

  // Is this the form this file knows? (its boxes, by name)
  const known = fields => { const has = new Set(Object.keys(fields).map(key)); return ["charactername", "classlevel", "hpmax", "strmod", "wpnname", "checkbox23"].every(k => has.has(k)); };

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

  // fields: what PdfForm.read answered. Answers { sheet, notes: [words for the player] }.
  function hero(fields) {
    const box = new Map(Object.entries(fields).map(([k, v]) => [key(k), v]));
    const text = k => { const v = box.get(key(k)); return typeof v === "string" ? v.trim() : ""; }, tick = n => { const v = box.get("checkbox" + n); return v === true || (typeof v === "string" && v !== "" && v !== "Off"); };
    const sheet = { name: text("CharacterName") || text("CharacterName 2") }, notes = [], more = [], look = [];
    if (!sheet.name) sheet.name = "New hero";
    const cls = text("ClassLevel"), rows = classesOf(cls);
    if (rows) {
      sheet.classes = rows; sheet.level = rows.reduce((n, r) => n + r.level, 0); sheet.cls = rows.map(r => r.classId[0].toUpperCase() + r.classId.slice(1) + " " + r.level).join(" / ");
      if (key(sheet.cls) !== key(cls)) more.push("Class & level on the sheet: " + cls);
    } else { sheet.cls = cls; sheet.level = within(number(cls), 1, 20) ?? 1; if (cls) look.push("class and level"); }
    sheet.race = text("Race");

    sheet.abil = {}; const unsure = [], empty = [];
    for (const k of ABILS) { const r = score(text(k), text(k + "mod")); sheet.abil[k] = r.score; if (r.unsure) unsure.push(NAMES[k]); if (r.empty) empty.push(NAMES[k]); }
    if (unsure.length) look.push("the ability score of " + unsure.join(", "));
    if (empty.length) notes.push(empty.length === 6 ? "The ability scores are empty on the sheet, so each is 10." : "These ability scores are empty on the sheet, so each is 10: " + empty.join(", ") + ".");
    // trained: the circle is filled in, or the bonus written there is the one a trained hero has
    const prof = 2 + Math.floor((sheet.level - 1) / 4), other = [];
    const training = (dot, written, ability, most, name) => {
      const plain = modOf(sheet.abil[ability]), n = number(written), is = [0, 1, 2].slice(0, most + 1).find(x => n === plain + x * prof), got = dot ? (is === 2 ? 2 : 1) : is || 0;
      if (n !== null && n !== plain + got * prof) other.push(`${name} ${sign(n)}`);
      return got;
    };
    sheet.saves = {}; for (const k of ABILS) sheet.saves[k] = training(tick(SAVE_DOT[k]), text("ST " + NAMES[k]), k, 1, NAMES[k] + " save") > 0;
    sheet.skills = {}; SKILLS.forEach(([name, ability, own], i) => { const t = training(tick(23 + i), text(own || name), ability, 2, name); if (t) sheet.skills[name] = t; });
    if (other.length) { notes.push("These bonuses on the sheet differ from what the table works out: " + other.join(", ") + ". They are in the hero's notes."); more.push("Other bonuses on the sheet: " + other.join(", ")); }

    const put = (k, box, lo, hi, name) => { const n = within(number(text(box)), lo, hi); if (n !== null) sheet[k] = n; else if (name) look.push(name); };
    put("ac", "AC", 0, 40, "Armor Class"); put("hpMax", "HPMax", 1, 999, "hit points"); put("speed", "Speed", 0, 200); put("xp", "XP", 0, 1e6);
    if (text("HDTotal") || text("HD")) sheet.hitDice = (text("HDTotal") || text("HD")).slice(0, 40);

    // a row with no number in it, or more than fits the row, is kept in words
    sheet.attacks = [];
    for (const [n, h, d] of [["Wpn Name", "Wpn1 AtkBonus", "Wpn1 Damage"], ["Wpn Name 2", "Wpn2 AtkBonus", "Wpn2 Damage"], ["Wpn Name 3", "Wpn3 AtkBonus", "Wpn3 Damage"]]) {
      const name = text(n), hit = text(h), dmg = text(d); if (!name && !hit && !dmg) continue;
      const save = /\bdc\s*(\d{1,2})\s*(str|dex|con|int|wis|cha)|\b(str|dex|con|int|wis|cha)\w*\s*(?:save\s*)?(?:dc\s*)?(\d{1,2})\b/i.exec(hit);
      sheet.attacks.push({ name: (name || "Attack").slice(0, 40), hit: save ? 0 : within(number(hit), -10, 30) ?? 0, dmg: dmg.slice(0, 40), ...(save ? { save: { dc: Number(save[1] || save[4]), abil: (save[2] || save[3]).toLowerCase() } } : {}) });
      if (name.length > 40 || dmg.length > 40) more.push(`Attack: ${name}, ${hit}, ${dmg}`);
    }
    if (text("AttacksSpellcasting")) more.push("Attacks & spellcasting:\n" + text("AttacksSpellcasting"));

    for (const [k, b] of Object.entries({ background: "Background", alignment: "Alignment", traits: "PersonalityTraits", ideals: "Ideals", bonds: "Bonds", flaws: "Flaws", profs: "ProficienciesLang", age: "Age", height: "Height", weight: "Weight",
      eyes: "Eyes", skin: "Skin", hair: "Hair", backstory: "Backstory", features: "Features and Traits", features2: "Feat+Traits", treasure: "Treasure" })) if (text(b)) sheet[k] = text(b);
    const allies = [text("FactionName"), text("Allies")].filter(Boolean).join("\n"); if (allies) sheet.allies = allies;
    const coins = ["PP", "GP", "EP", "SP", "CP"].filter(k => number(text(k))).map(k => `${text(k)} ${k.toLowerCase()}`).join(", ");
    sheet.inventory = [text("Equipment"), coins && "Coins on the sheet: " + coins].filter(Boolean).join("\n");

    const ability = ABILS.find(k => key(text("SpellcastingAbility 2")).startsWith(k)); if (ability) sheet.spellAbil = ability;
    const lines = SPELL_FROM.map((from, level) => {
      const ids = level ? [...(level === 1 ? [15] : []), ...Array.from({ length: (SPELL_FROM[level + 1] || LAST_SPELL + 1) - from }, (_, i) => from + i)] : CANTRIPS;
      const names = ids.map(n => text(spellBox(n))).filter(Boolean), slots = level ? number(text("SlotsTotal " + (18 + level))) : null;
      return names.length || slots ? `${level ? "Level " + level : "Cantrips"}${slots ? ` (${slots} slot${slots === 1 ? "" : "s"})` : ""}: ${names.join(", ")}`.trim() : "";
    }).filter(Boolean);
    if (lines.length) { const head = [text("Spellcasting Class 2"), text("SpellSaveDC 2") && "save DC " + text("SpellSaveDC 2"), text("SpellAtkBonus 2") && "attack " + text("SpellAtkBonus 2")].filter(Boolean).join(", "); sheet.spells = [head, ...lines].filter(Boolean).join("\n"); }
    if (more.length) sheet.notes = more.join("\n\n");
    if (look.length) notes.unshift("Could not be read for certain, so check it: " + look.join("; ") + ".");
    notes.push("The hero comes in with the numbers on the sheet. Spells and equipment come as text: they are not buttons yet.");
    return { sheet, notes };
  }

  const isPdf = async file => { const b = new Uint8Array(await file.slice(0, 1024).arrayBuffer()); return String.fromCharCode(...b).includes("%PDF-"); };
  // the identity of a hero: the same for the same boxes, so that the same PDF brought in twice is one hero
  function idOf(fields) {
    const s = JSON.stringify(Object.entries(fields).sort((a, b) => (a[0] < b[0] ? -1 : 1))); let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
    return "pdf-" + [a, b].map(n => (n >>> 0).toString(16).padStart(8, "0")).join("");
  }
  // A PDF as a hero: { sheet, notes }. Throws with words for the person.
  async function read(data) {
    const { fields } = await PdfForm.read(data);
    if (!known(fields)) throw new PdfForm.PdfError("OTHER_FORM", "This PDF is a form, but not the fillable 5e character sheet, so its boxes are not known here.");
    if (!Object.values(fields).some(v => typeof v === "string" && v.trim())) throw new PdfForm.PdfError("EMPTY_FORM", "This character sheet is empty: nothing is typed in its boxes.");
    const { sheet, notes } = hero(fields); return { sheet: { id: idOf(fields), ...sheet }, notes };
  }
  // What the person chose, as the text of a hero file: { text, notes }. A hero file is passed on as it is. heroFile: the engine's.
  async function asHeroFile(file, heroFile) {
    if (!(await isPdf(file))) return { text: await file.text(), notes: [] };
    const { sheet, notes } = await read(await file.arrayBuffer());
    return { text: JSON.stringify(heroFile.write({ sheet, catalogs: {} })), notes };
  }
  return { read, hero, isPdf, known, asHeroFile };
});
