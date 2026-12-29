// Diabolic VTT - the standard format of every kind of thing that can be imported (docs/import-formats.md). Whatever comes in, a PDF, pasted text,
// a table or a sheet somebody filled in, is made into exactly this before anything is saved. The fields and how an answer is read are in
// homebrew-fields.js, a monster's in monster-statblock.js, the file around them in content-contract.js; this names them all in one place.
//   KINDS                 every kind of a homebrew file, in the order of the page
//   of(kind)              its fields: [{ key, label, needed, asked, hint, looks, example }]; example is the value as the file has it
//   sheet(kind)           a blank sheet as text, to be filled in with any program and imported
//   has(lines)            whether these lines are of a sheet
//   read(lines)           the filled sheets in them, as homebrew-text.js gives what it finds: [{ kind, id, name, data, page, source, left }]
//   reference()           the tables of docs/import-formats.md
// lines are { text, page, size } as client/pdf-text.js and homebrew-text.js linesOf make them. Pure: no page, no files.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./homebrew-fields.js"), require("./monster-statblock.js"));
  else root.ImportFormats = factory(root.HomebrewFields, root.MonsterStatblock);
})(typeof globalThis === "object" ? globalThis : this, function (Fields, Statblock) {
  "use strict";
  const KINDS = Object.freeze(["spell", "item", "magic-item", "weapon", "armor", "monster", "npc", "feat", "background", "race", "subclass", "class", "effect", "condition", "ability", "poison", "disease", "trap", "madness", "mechanic", "lore"]);
  const LIMITS = { sheets: 500, value: 15000 };

  // ---------- the fields ----------
  // what an answer looks like, for each way of reading one
  const LOOKS = { line: "a line of text", text: "text, as long as it needs", word: "one of the list", bool: "yes or no", whole: "a whole number", number: "a number", list: "words with commas between them", names: "names with commas between them", skills: "skills with commas between them",
    levels: "a line for each: the level, a colon, the name, a full stop, what it does", reach: "two numbers with a slash", dex: "one of the list", abilities: "abilities, each with a number", level: "one of the list", dice: "dice", ability: "one of the list", cost: "an amount and a coin: cp, sp, ep, gp or pp",
    weight: "a number of pounds", components: "V, S, M, the material in brackets", charges: "a number, and when they come back", saves: "two abilities", armors: "light, medium, heavy, shields", slugs: "names with commas between them", casting: "one of the list", changes: "a line for each change", effects: "a line for each thing it does", difficulty: "a number, or words for one that grows", does: "a line for each, from the list below this table", scores: "abilities, each with a score from 1 to 30", entries: "a paragraph for each: its name, a full stop, what it does", monster: "a monster of the free rules by its name, or any by its key",
    lasts: "rounds, minutes, or until something happens" };
  const NAME = { key: "name", label: "Name", needed: true, asked: true, hint: "", looks: "a line of text", example: "Lantern Call" };
  const SECRET = { key: "dmOnly", label: "Only for the DM", needed: false, asked: false, hint: "yes or no", looks: "yes or no", example: true };
  // a monster's: [key, label, what it looks like, example as it is typed, needed, choices]
  const ENTRIES = "a paragraph for each: its name, a full stop, what it does", ABILITY = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" }, NUMBERS = ["ac", "hp", "xp", "classLevel"], LISTS = ["traits", "actions", "reactions", "legendaryActions"];
  const MONSTER = [["size", "Size", "one of the list", "Medium", true, Statblock.SIZES], ["type", "Kind of creature", "a word", "beast", true], ["tags", "Tags", "a line of text", "goblinoid"], ["alignment", "Alignment", "a line of text", "neutral evil"], ["class", "Class", "a class, for a monster that has one", "wizard"], ["classLevel", "Level of the class", "a number from 1 to 20", "5"],
    ["ac", "Armor class", "a number from 1 to 40", "13", true], ["acNote", "Armor", "a line of text", "natural armor"], ["hp", "Hit points", "a number from 1 to 9999", "22", true], ["hitDice", "Hit dice", "dice", "4d8 + 4"], ["speed", "Speed", "feet, and other ways to move", "30 ft., swim 30 ft."],
    ...Object.entries(ABILITY).map(([k, v]) => ["abilities/" + k, v, "a number from 1 to 30", "14", true]),
    ["saves", "Saving throws", "abilities, each with a number", "Dex +6, Con +13"], ["skills", "Skills", "skills, each with a number", "Stealth +6"], ["vulnerabilities", "Vulnerable to", "kinds of damage", "fire"], ["resistances", "Resists", "kinds of damage", "cold"],
    ["immunities", "Immune to damage", "kinds of damage", "poison"], ["conditionImmunities", "Immune to conditions", "conditions", "charmed"], ["senses", "Senses", "a line of text", "darkvision 60 ft."], ["languages", "Languages", "a line of text", "Common"], ["cr", "Challenge rating", "0, 1/8, 1/4, 1/2 or 1 to 30", "1/2"], ["xp", "Experience points", "a number", "100"],
    ["traits", "Traits", ENTRIES, "Drawn to Light. The crab moves toward the brightest light."], ["actions", "Actions", ENTRIES, "Claw. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 6 (1d8 + 2) bludgeoning damage."], ["reactions", "Reactions", ENTRIES, "Shell. The crab adds 2 to its armor class against one attack."], ["legendaryIntro", "Legendary actions, the first lines", "text", "The crab can take 1 legendary action."], ["legendaryActions", "Legendary actions", ENTRIES, "Scuttle. The crab moves up to its speed."]];
  const entriesOf = text => { const i = text.indexOf(". "); return [{ name: text.slice(0, i), text: text.slice(i + 2) }]; };
  const choices = list => list.length > 3 && /^Level \d$/.test(list.at(-1)) ? list[0] + ", or " + list[1] + " to " + list.at(-1) : list.join(", ");
  const small = s => /^[A-Z][a-z]/.test(s) && !/^(Dexterity|Two)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
  function of(kind) {
    if (kind === "monster") return [NAME, ...MONSTER.map(([key, label, looks, typed, needed, options]) => ({ key, label, needed: !!needed, asked: !!needed || key === "actions", hint: options ? choices(options) : LISTS.includes(key) ? looks : "for example: " + typed, looks: options ? choices(options) : looks,
      example: LISTS.includes(key) ? entriesOf(typed) : NUMBERS.includes(key) || key.includes("/") ? Number(typed) : typed })), SECRET];
    if (!KINDS.includes(kind)) return [];
    return [NAME, ...Fields.of(kind).map(f => {
      const typed = f.options ? f.options[Math.min(1, f.options.length - 1)][1] : f.how === "text" ? "What it is and what it does." : f.example, list = f.how === "casting" ? "like a wizard, a paladin or a warlock, with Intelligence, Wisdom or Charisma. For example: " + typed : f.options && f.how !== "bool" ? choices(f.options.map(o => o[1])) : "";
      return { key: f.key, label: f.label, needed: f.ask === "must", asked: f.ask !== "more", hint: list || (f.how === "does" ? "a line for each, any of these: " + Object.values(Fields.DOES).join("; ") : f.how === "bool" ? "yes or no" : f.how === "text" ? "" : ["levels", "changes", "effects", "entries"].includes(f.how) ? LOOKS[f.how] + ". For example: " + f.example : "for example: " + f.example), looks: list || LOOKS[f.how], example: f.how === "bool" ? true : f.how === "text" ? typed : Fields.read(kind, f.key, typed) };
    }), SECRET];
  }

  // ---------- a blank sheet ----------
  const TOP = ["DIABOLIC VTT SHEET", "Write behind the colons. What stands in square brackets only explains. Leave a line empty when you do not know it: you are asked, and may skip it. Write - when there is none.", "For another thing copy everything from \"Kind\" on. Save as text or as a PDF, and choose the file in the Homebrew panel."];
  function sheet(kind) {
    const list = of(kind); if (!list.length) return "";
    return [...TOP, "", "Kind: " + Fields.called(kind), "", ...list.map(f => { const hint = [f.needed ? "needed" : "", f.hint].filter(Boolean).join("; "); return f.label + (hint ? " [" + hint.replace(/[[\]]/g, "") + "]" : "") + ": "; })].join("\r\n") + "\r\n";
  }

  // ---------- a filled one ----------
  const straight = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2212]/g, "-").trim(), KIND = /^kind\s*(?:\[[^\]]*\])?\s*:\s*(.+)$/i;
  const kindOf = text => { const m = KIND.exec(straight(text)); return m ? KINDS.find(k => Fields.plain(Fields.called(k)) === Fields.plain(m[1]) || Fields.plain(k) === Fields.plain(m[1])) : undefined; };
  const isName = t => /^name\s*(?:\[|:)/i.test(straight(t));
  const startsAt = (lines, i) => !!kindOf(lines[i].text) && lines.slice(i + 1, i + 6).some(l => isName(l.text));
  const has = lines => lines.some((l, i) => startsAt(lines, i));
  function read(lines) {
    const at = lines.flatMap((l, i) => startsAt(lines, i) ? [i] : []).slice(0, LIMITS.sheets);
    return at.map((from, n) => readOne(lines.slice(from, at[n + 1] ?? lines.length).filter(l => !TOP.some(t => l.text && t.startsWith(l.text.trim()) && l.text.trim().length > 12)))).filter(Boolean);
  }
  function readOne(lines) {
    const kind = kindOf(lines[0].text), list = of(kind), labels = new Map(list.map(f => [f.label.toLowerCase(), f])), names = [...labels.keys()].sort((a, b) => b.length - a.length), said = new Map(); let now = null, hint = "";
    for (const l of lines.slice(1)) {
      let t = l.text.trim(); if (hint) { t = hint + " " + t; hint = ""; }
      const low = straight(t).toLowerCase(), label = names.find(n => low.startsWith(n) && /^\s*(\[|:|$)/.test(low.slice(n.length))), f = labels.get(label), m = f && /^\s*(\[[^\]]*\]?)?\s*(:?)/.exec(t.slice(label.length));
      if (f && !said.has(f.key)) { // (a label that was there already is part of a text)
        if (m[1] && !m[1].endsWith("]")) { hint = t; if (t.length < 1500) continue; hint = ""; } // the explanation goes on in the next line
        if (m[2] || m[1]) { const rest = t.slice(label.length + m[0].length); now = { f, lines: rest.trim() ? [rest.trim()] : [], wrapped: !!l.size }; said.set(f.key, now); continue; }
      }
      if (now) { if (!t) now.gap = true; else { if (now.gap && now.lines.length) now.lines.push(""); now.gap = false; now.lines.push(t); } }
    }
    const typed = {}; for (const [k, v] of said) typed[k] = (v.wrapped ? unwrapped(v.lines) : v.lines.join("\n")).trim().slice(0, LIMITS.value);
    const none = Object.keys(typed).filter(k => /^[-\u2013\u2014]$/.test(typed[k]) || /^(none|n\/a)$/i.test(typed[k]) && k !== "dex" && k !== "toolChoices" && k !== "languageChoices"); for (const k of none) delete typed[k];
    const name = (typed.name || "").replace(/\s+/g, " ").slice(0, 80), secret = /^(yes|y|true|x)$/i.test(typed.dmOnly || ""); if (!Object.values(typed).some(Boolean)) return null; // nobody filled it in
    const made = kind === "monster" ? monster(typed) : plain(kind, typed), left = none.filter(k => k !== "name" && k !== "dmOnly" && !(list.find(f => f.key === k) || {}).needed).map(k => "/data/" + k);
    return { kind, id: Fields.slug(name).slice(0, 56), name, ...(secret ? { dmOnly: true } : {}), data: made, page: lines[0].page, source: lines.map(l => l.text).join("\n").trim(), ...(left.length ? { left } : {}) };
  }
  // a PDF breaks the lines where the page ends; a new paragraph begins behind a full sentence, or with a level of its own
  const unwrapped = lines => lines.reduce((s, l) => !s ? l : !l ? s + "\n" : s + (/[.!?]$/.test(s) && /^[A-Z\d+-]/.test(l) || /^\d{1,2}\s*:/.test(l) || s.endsWith("\n") ? "\n" : " ") + l, "");
  // What cannot be read stays as it was typed: the check names it, and its box shows it.
  function plain(kind, typed) {
    const answers = Object.fromEntries(Object.entries(typed).filter(([k, v]) => v && k !== "name" && k !== "dmOnly").map(([k, v]) => ["/data/" + k, v])), { raw, wrong } = Fields.fill({ kind, name: "x", data: {} }, [], answers);
    for (const p of Object.keys(wrong)) Fields.put(raw.data, p.slice(6), answers[p]); return raw.data;
  }
  function monster(typed) {
    const d = {}, number = v => /^\d{1,7}$/.test(v.replace(/,/g, "")) ? Number(v.replace(/,/g, "")) : v;
    for (const [key] of MONSTER) { const v = typed[key]; if (!v || LISTS.includes(key)) continue; if (key.startsWith("abilities/")) (d.abilities = d.abilities || {})[key.slice(10)] = number(v.replace(/\s*\([+-]?\d+\)$/, "")); else d[key] = NUMBERS.includes(key) ? number(v) : v.replace(/\s+/g, " "); }
    if (typeof d.size === "string") d.size = Statblock.SIZES.find(s => s.toLowerCase() === d.size.toLowerCase()) || d.size;
    // the paragraphs are read by the reader of stat blocks, below a block with nothing else in it
    for (const key of LISTS) if (typed[key]) { const [m] = Statblock.readText("X\nMedium beast, unaligned\nArmor Class 10\nHit Points 1\nSpeed 30 ft.\nSTR DEX CON INT WIS CHA\n10 10 10 10 10 10\nChallenge 1 (200 XP)\nActions\n" + typed[key]).monsters; if (m && m.actions) d[key] = m.actions; }
    return d;
  }

  // ---------- the reference page ----------
  const cell = s => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const DOING = "\n\nWhat a condition can do. Each is something the conditions of the 2014 rules do already; write it as in either column. Anything else belongs in the description, and is done by whoever runs the table.\n\n| On the sheet | In a file |\n|---|---|\n" + Object.entries(Fields.DOES).map(([k, v]) => `| ${v} | \`${k}\` |`).join("\n");
  const reference = () => KINDS.map(kind => `### ${Fields.called(kind)}\n\n\`${kind}\` in a file. [Blank sheet](import-sheets/${kind}.txt).\n\n| On the sheet | Needed | What goes in | In a file |\n|---|---|---|---|\n` +
    of(kind).map(f => `| ${cell(f.label)} | ${f.needed ? "**yes**" : f.asked ? "asked for" : ""} | ${cell(f.looks)} | \`${cell(inFile(f))}\` |`).join("\n") + (kind === "condition" ? DOING : "")).join("\n\n");
  const inFile = f => { const [a, b] = f.key.split("/"); return b ? `"${a}": { "${b}": ${JSON.stringify(f.example)} }` : `"${f.key}": ${JSON.stringify(f.example)}`; };
  return Object.freeze({ KINDS, of, sheet, has, read, reference });
});
